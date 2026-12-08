"""Customer segmentation (K-Means) service.

Isolated from the churn service: it has its own artifacts under
``deployment/segmentation`` and is loaded lazily on first use, so a problem here
can never prevent the churn model from starting.
"""
