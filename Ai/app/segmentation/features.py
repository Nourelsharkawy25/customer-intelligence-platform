"""Feature engineering for the customer segmentation model.

``build_features_from_transactions`` reproduces, step by step, the cleaning and
aggregation done in the training notebook (customer-segmentation.ipynb), but only
for the four features the exported pipeline was trained on:
RecencyDays, Frequency, Monetary, CustomerTenureDays.

``validate_customer_features`` checks a table that already has those columns.
"""
import numpy as np
import pandas as pd


TRANSACTION_COLUMNS = [
    "InvoiceNo",
    "StockCode",
    "Description",
    "Quantity",
    "InvoiceDate",
    "UnitPrice",
    "CustomerID",
    "Country",
]

# Stock codes that are not products (notebook cell 33).
NON_PRODUCT_CODES = ["POST", "DOT", "C2", "M", "BANK CHARGES", "23444"]

# Order lines whose description marks them as fees/charges, not merchandise (notebook cell 48).
NON_MERCHANDISE_PATTERN = (
    r"POSTAGE|DOTCOM POSTAGE|MANUAL|BANK CHARGES|"
    r"AMAZON FEE|CRUK COMMISSION|CARRIAGE|DISCOUNT"
)


class FeatureError(ValueError):
    """Input data cannot be turned into model features."""

    def __init__(self, message: str, errors: list[dict] | None = None):
        super().__init__(message)
        self.message = message
        self.errors = errors or []


def normalize_customer_id(series: pd.Series) -> pd.Series:
    """Return CustomerID as clean text: 12346.0 -> '12346'. Missing values stay missing."""

    def clean(value: object) -> str | None:
        if pd.isna(value):
            return None
        text = str(value).strip()
        if not text:
            return None
        try:
            number = float(text)
        except ValueError:
            return text
        if np.isfinite(number) and number.is_integer():
            return str(int(number))
        return text

    mapping = {value: clean(value) for value in series.dropna().unique()}
    return series.map(mapping).astype(object)


def parse_dates(series: pd.Series) -> pd.Series:
    parsed = pd.to_datetime(series, errors="coerce")
    if parsed.isna().sum() > series.isna().sum():
        # The first value fixed one date format and others did not match it: parse each value on its own.
        parsed = pd.to_datetime(series, errors="coerce", format="mixed")
    return parsed


def build_features_from_transactions(
    raw: pd.DataFrame, snapshot_date: pd.Timestamp | None = None
) -> tuple[pd.DataFrame, dict]:
    """Aggregate a raw Online Retail style transaction table to one row per customer.

    Orders dated on or after ``snapshot_date`` are ignored. When ``snapshot_date`` is
    None it is the day after the latest InvoiceDate in the file.
    """
    cleaning: dict[str, int] = {}
    df = raw[TRANSACTION_COLUMNS].copy()
    cleaning["rows_read"] = int(len(df))

    df["InvoiceDate"] = parse_dates(df["InvoiceDate"])
    df["Quantity"] = pd.to_numeric(df["Quantity"], errors="coerce")
    df["UnitPrice"] = pd.to_numeric(df["UnitPrice"], errors="coerce")
    for column in ("InvoiceNo", "StockCode"):
        df[column] = df[column].astype("string").str.strip().astype(object)
    df["CustomerID"] = normalize_customer_id(df["CustomerID"])

    unparseable = (
        df["InvoiceDate"].isna()
        | df["Quantity"].isna()
        | df["UnitPrice"].isna()
        | df["InvoiceNo"].isna()
        | df["StockCode"].isna()
    )
    cleaning["rows_unparseable"] = int(unparseable.sum())
    df = df[~unparseable]
    if df.empty:
        raise FeatureError("No valid transaction rows were found (check InvoiceNo, StockCode, Quantity, InvoiceDate and UnitPrice).")

    if snapshot_date is None:
        snapshot_date = df["InvoiceDate"].max().normalize() + pd.DateOffset(days=1)
    snapshot_date = pd.Timestamp(snapshot_date)

    before = len(df)
    df = df.drop_duplicates()
    cleaning["duplicate_rows_removed"] = int(before - len(df))

    before = len(df)
    df = df.dropna(subset=["CustomerID"])
    cleaning["missing_customer_id_removed"] = int(before - len(df))

    before = len(df)
    df = df[~df["InvoiceNo"].str.startswith("C")]
    cleaning["cancellations_removed"] = int(before - len(df))

    before = len(df)
    df = df[df["Quantity"] > 0]
    cleaning["non_positive_quantity_removed"] = int(before - len(df))

    before = len(df)
    df = df[df["UnitPrice"] > 0]
    cleaning["non_positive_price_removed"] = int(before - len(df))

    before = len(df)
    df = df[~df["StockCode"].isin(NON_PRODUCT_CODES)].copy()
    cleaning["non_product_codes_removed"] = int(before - len(df))

    if df.empty:
        raise FeatureError("No valid purchase rows remain after cleaning (cancellations, returns, free items and non-product codes are removed).")

    df["TotalPrice"] = df["Quantity"] * df["UnitPrice"]

    orders = (
        df.groupby("InvoiceNo")
        .agg(
            CustomerID=("CustomerID", "first"),
            OrderDate=("InvoiceDate", "min"),
            Country=("Country", "first"),
        )
        .reset_index()
    )

    is_merchandise = ~df["Description"].fillna("").str.contains(NON_MERCHANDISE_PATTERN, case=False, regex=True)
    order_values = df[is_merchandise].groupby("InvoiceNo").agg(OrderValue=("TotalPrice", "sum")).reset_index()
    orders = orders.merge(order_values, on="InvoiceNo", how="inner")
    cleaning["orders_after_cleaning"] = int(len(orders))

    observed = orders[orders["OrderDate"] < snapshot_date]
    cleaning["orders_on_or_after_snapshot_ignored"] = int(len(orders) - len(observed))
    if observed.empty:
        raise FeatureError(
            f"No orders were placed before the snapshot date {snapshot_date.date()}. "
            "Use a snapshot date later than the first order."
        )

    customers = (
        observed.groupby("CustomerID")
        .agg(
            RecencyDate=("OrderDate", "max"),
            FirstPurchaseDate=("OrderDate", "min"),
            Frequency=("InvoiceNo", "nunique"),
            Monetary=("OrderValue", "sum"),
        )
        .reset_index()
    )
    customers["RecencyDays"] = (snapshot_date - customers["RecencyDate"]).dt.days
    customers["CustomerTenureDays"] = (snapshot_date - customers["FirstPurchaseDate"]).dt.days.clip(lower=1)

    countries = observed.groupby("CustomerID")["Country"].agg(lambda x: x.mode().iloc[0]).reset_index()
    customers = customers.merge(countries, on="CustomerID", how="left")

    result = customers[["CustomerID", "RecencyDays", "Frequency", "Monetary", "CustomerTenureDays", "Country"]]
    info = {"snapshot_date": snapshot_date, "cleaning": cleaning}
    return result, info


def validate_customer_features(
    raw: pd.DataFrame, features: list[str]
) -> tuple[pd.DataFrame, list[dict], list[str]]:
    """Validate a table that already contains the model features.

    Returns (valid rows, skipped rows with reasons, warnings). Rows that would make the
    model fail (missing values, negative numbers) are skipped, never silently fixed.
    """
    df = raw.copy()
    df.columns = [str(column).strip() for column in df.columns]
    missing = [name for name in features if name not in df.columns]
    if missing:
        raise FeatureError(
            "Missing required feature columns: " + ", ".join(missing),
            [{"field": name, "message": "column is required"} for name in missing],
        )
    if df.empty:
        raise FeatureError("The file has no data rows.")

    row_numbers = pd.Series(np.arange(1, len(df) + 1), index=df.index)  # 1-based data row, header excluded
    if "CustomerID" in df.columns:
        customer_ids = normalize_customer_id(df["CustomerID"])
    else:
        customer_ids = pd.Series([f"row-{n}" for n in row_numbers], index=df.index, dtype=object)

    numbers = pd.DataFrame({name: pd.to_numeric(df[name], errors="coerce") for name in features}, index=df.index)

    reason = pd.Series([None] * len(df), index=df.index, dtype=object)

    def flag(mask: pd.Series, text: str) -> None:
        mask = mask & reason.isna()
        reason[mask] = text

    flag(customer_ids.isna(), "CustomerID is empty")
    for name in features:
        flag(~np.isfinite(numbers[name].to_numpy(dtype=float)), f"{name} is missing or not a finite number")
    flag(numbers["RecencyDays"] < 0, "RecencyDays must be >= 0")
    flag(numbers["Frequency"] < 1, "Frequency must be >= 1")
    flag(numbers["Monetary"] < 0, "Monetary must be >= 0")
    flag(numbers["CustomerTenureDays"] < 0, "CustomerTenureDays must be >= 0")

    still_valid = reason.isna()
    duplicate = customer_ids.where(still_valid).duplicated(keep="first") & still_valid
    flag(duplicate, "Duplicate CustomerID (first occurrence kept)")

    skipped = [
        {
            "row": int(row_numbers[index]),
            "customer_id": None if pd.isna(customer_ids[index]) else str(customer_ids[index]),
            "reason": str(text),
        }
        for index, text in reason.items()
        if text is not None
    ]

    valid = reason.isna()
    clean = numbers[valid].copy()
    clean.insert(0, "CustomerID", customer_ids[valid])
    warnings: list[str] = []
    zero_tenure = clean["CustomerTenureDays"] < 1
    if zero_tenure.any():
        clean.loc[zero_tenure, "CustomerTenureDays"] = 1
        warnings.append(
            f"{int(zero_tenure.sum())} customer(s) had CustomerTenureDays below 1; "
            "set to 1, as in the training notebook."
        )
    if "Country" in df.columns:
        clean["Country"] = df.loc[valid, "Country"].astype("string").fillna("").astype(object)
    return clean.reset_index(drop=True), skipped, warnings
