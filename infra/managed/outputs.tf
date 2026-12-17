output "postgres_host" {
  value = aws_db_instance.main.address
}

output "postgres_bootstrap_secret_arn" {
  value = aws_db_instance.main.master_user_secret[0].secret_arn
}

output "redis_host" {
  value = aws_elasticache_replication_group.main.primary_endpoint_address
}

output "opensearch_url" {
  value = "https://${aws_opensearch_domain.main.endpoint}"
}

output "runtime_secret_arns" {
  value = { for name, secret in aws_secretsmanager_secret.runtime : name => secret.arn }
}

output "r2_bucket_names" {
  value = { private = cloudflare_r2_bucket.private.name, backup = cloudflare_r2_bucket.backup.name }
}
