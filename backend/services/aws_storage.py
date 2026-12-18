import os
from typing import Any

from schemas import AuditReport


def save_audit(report: AuditReport) -> str:
    """Return vault reference for SQLite-backed report and optionally archive encrypted copy to AWS S3."""
    bucket = os.getenv("AWS_S3_BUCKET", "").strip()
    region = os.getenv("AWS_REGION", "ap-south-1").strip()
    if bucket:
        try:
            import boto3  # type: ignore

            payload = report.model_dump_json(indent=2)
            s3_key = f"audits/{report.audit_id}.json"
            client = boto3.client("s3", region_name=region)
            client.put_object(
                Bucket=bucket,
                Key=s3_key,
                Body=payload.encode("utf-8"),
                ContentType="application/json",
                ServerSideEncryption="AES256",
            )
            return f"s3://{bucket}/{s3_key}"
        except Exception:
            return f"vault://audit/{report.audit_id}"

    return f"vault://audit/{report.audit_id}"
