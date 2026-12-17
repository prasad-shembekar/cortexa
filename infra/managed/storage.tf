locals {
  bucket_name = "${var.r2_name_prefix}-${var.environment}"
}

resource "cloudflare_r2_bucket" "private" {
  account_id = var.cloudflare_account_id
  name       = local.bucket_name
}

resource "cloudflare_r2_bucket" "backup" {
  account_id = var.cloudflare_account_id
  name       = "${local.bucket_name}-backup"
}

resource "cloudflare_r2_managed_domain" "disabled" {
  for_each = {
    application = cloudflare_r2_bucket.private.name
    backup      = cloudflare_r2_bucket.backup.name
  }
  account_id  = var.cloudflare_account_id
  bucket_name = each.value
  enabled     = false
}

resource "cloudflare_r2_bucket_lifecycle" "private" {
  account_id  = var.cloudflare_account_id
  bucket_name = cloudflare_r2_bucket.private.name
  rules = concat(
    [{
      id         = "cancel-incomplete-uploads"
      enabled    = true
      conditions = { prefix = "" }
      abort_multipart_uploads_transition = {
        condition = { type = "Age", max_age = 604800 }
      }
    }],
    [for prefix in ["personal-archives/", "organization-archives/"] : {
      id         = "expire-${trimsuffix(prefix, "/")}"
      enabled    = true
      conditions = { prefix = prefix }
      delete_objects_transition = {
        condition = { type = "Age", max_age = 259200 }
      }
    }],
  )
}
