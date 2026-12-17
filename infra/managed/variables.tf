variable "environment" {
  type = string
  validation {
    condition     = contains(["staging", "production"], var.environment)
    error_message = "Choose staging or production."
  }
}

variable "aws_region" { type = string }
variable "vpc_id" { type = string }
variable "application_security_group_id" { type = string }

variable "private_subnet_ids" {
  type = list(string)
  validation {
    condition     = length(distinct(var.private_subnet_ids)) >= 2
    error_message = "Provide at least two private subnets in distinct availability zones."
  }
}

variable "postgres_version" {
  type = string
  validation {
    condition     = can(regex("^17[.][0-9]+$", var.postgres_version))
    error_message = "Choose a supported PostgreSQL 17 minor version in the target region."
  }
}

variable "opensearch_engine_version" {
  type    = string
  default = "OpenSearch_2.19"
}

variable "opensearch_bootstrap_password" {
  type      = string
  sensitive = true
}

variable "redis_auth_token" {
  type      = string
  sensitive = true
}

variable "cloudflare_account_id" { type = string }

variable "monthly_budget_usd" {
  type    = number
  default = 0
}

variable "cost_alert_email" {
  type      = string
  default   = ""
  sensitive = true
}

variable "r2_name_prefix" {
  type = string
  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9-]{2,30}$", var.r2_name_prefix))
    error_message = "Provide a lower-case globally recognizable bucket prefix."
  }
}
