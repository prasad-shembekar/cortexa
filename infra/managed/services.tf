locals {
  name       = "cortexa-${var.environment}"
  production = var.environment == "production"
  ports      = { postgres = 5432, redis = 6379, search = 443 }
}

resource "aws_security_group" "data" {
  for_each    = local.ports
  name_prefix = "${local.name}-${each.key}-"
  description = "Cortexa ${each.key} from application hosts"
  vpc_id      = var.vpc_id
}

resource "aws_vpc_security_group_ingress_rule" "from_application" {
  for_each                     = local.ports
  security_group_id            = aws_security_group.data[each.key].id
  referenced_security_group_id = var.application_security_group_id
  ip_protocol                  = "tcp"
  from_port                    = each.value
  to_port                      = each.value
}

resource "aws_db_subnet_group" "main" {
  name       = local.name
  subnet_ids = var.private_subnet_ids
}

resource "aws_db_parameter_group" "postgres" {
  name   = "${local.name}-postgres17"
  family = "postgres17"
  parameter {
    name  = "rds.force_ssl"
    value = "1"
  }
}

resource "aws_db_instance" "main" {
  identifier                  = local.name
  engine                      = "postgres"
  engine_version              = var.postgres_version
  instance_class              = local.production ? "db.t4g.medium" : "db.t4g.small"
  db_name                     = "cortexa"
  username                    = "cortexa_bootstrap"
  manage_master_user_password = true
  allocated_storage           = local.production ? 50 : 20
  max_allocated_storage       = local.production ? 250 : 100
  storage_type                = "gp3"
  storage_encrypted           = true
  publicly_accessible         = false
  multi_az                    = local.production
  auto_minor_version_upgrade  = true
  deletion_protection         = local.production
  backup_retention_period     = local.production ? 14 : 7
  copy_tags_to_snapshot       = true
  final_snapshot_identifier   = "${local.name}-final"
  db_subnet_group_name        = aws_db_subnet_group.main.name
  parameter_group_name        = aws_db_parameter_group.postgres.name
  vpc_security_group_ids      = [aws_security_group.data["postgres"].id]
}

resource "aws_elasticache_subnet_group" "main" {
  name       = local.name
  subnet_ids = var.private_subnet_ids
}

resource "aws_elasticache_replication_group" "main" {
  replication_group_id       = local.name
  description                = "Cortexa queue and authentication Redis"
  engine                     = "redis"
  engine_version             = "7.1"
  node_type                  = "cache.t4g.small"
  num_cache_clusters         = local.production ? 2 : 1
  automatic_failover_enabled = local.production
  multi_az_enabled           = local.production
  parameter_group_name       = aws_elasticache_parameter_group.redis.name
  subnet_group_name          = aws_elasticache_subnet_group.main.name
  security_group_ids         = [aws_security_group.data["redis"].id]
  transit_encryption_enabled = true
  transit_encryption_mode    = "required"
  at_rest_encryption_enabled = true
  auth_token                 = var.redis_auth_token
  auth_token_update_strategy = "SET"
  snapshot_retention_limit   = local.production ? 7 : 1
}

resource "aws_elasticache_parameter_group" "redis" {
  name   = "${local.name}-redis7"
  family = "redis7"
  parameter {
    name  = "maxmemory-policy"
    value = "noeviction"
  }
}

data "aws_partition" "current" {}
data "aws_caller_identity" "current" {}

resource "aws_opensearch_domain" "main" {
  domain_name    = local.name
  engine_version = var.opensearch_engine_version
  cluster_config {
    instance_type          = "m6g.large.search"
    instance_count         = local.production ? 2 : 1
    zone_awareness_enabled = local.production
    dynamic "zone_awareness_config" {
      for_each = local.production ? [2] : []
      content {
        availability_zone_count = zone_awareness_config.value
      }
    }
  }
  vpc_options {
    subnet_ids         = slice(var.private_subnet_ids, 0, local.production ? 2 : 1)
    security_group_ids = [aws_security_group.data["search"].id]
  }
  ebs_options {
    ebs_enabled = true
    volume_size = local.production ? 40 : 20
    volume_type = "gp3"
  }
  encrypt_at_rest { enabled = true }
  node_to_node_encryption { enabled = true }
  domain_endpoint_options {
    enforce_https       = true
    tls_security_policy = "Policy-Min-TLS-1-2-2019-07"
  }
  advanced_security_options {
    enabled                        = true
    anonymous_auth_enabled         = false
    internal_user_database_enabled = true
    master_user_options {
      master_user_name     = "cortexa_bootstrap"
      master_user_password = var.opensearch_bootstrap_password
    }
  }
  # HTTP Basic authentication is evaluated by OpenSearch fine-grained access control.
  # The resource endpoint is private and accessible only from the workload security group.
  access_policies = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = "*"
      Action    = "es:ESHttp*"
      Resource  = "arn:${data.aws_partition.current.partition}:es:${var.aws_region}:${data.aws_caller_identity.current.account_id}:domain/${local.name}/*"
    }]
  })
}

resource "aws_secretsmanager_secret" "runtime" {
  for_each                = toset(["runtime-env", "migration-database-url"])
  name                    = "cortexa/${var.environment}/${each.key}"
  recovery_window_in_days = 30
}
