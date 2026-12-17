resource "aws_budgets_budget" "cost" {
  count        = var.monthly_budget_usd > 0 ? 1 : 0
  name         = local.name
  budget_type  = "COST"
  limit_amount = tostring(var.monthly_budget_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  cost_filter {
    name   = "TagKeyValue"
    values = [join("$", ["user:Environment", var.environment])]
  }

  notification {
    comparison_operator       = "GREATER_THAN"
    threshold                 = 80
    threshold_type            = "PERCENTAGE"
    notification_type         = "ACTUAL"
    subscriber_email_addresses = [var.cost_alert_email]
  }

  lifecycle {
    precondition {
      condition     = length(var.cost_alert_email) > 0
      error_message = "An operator email is required for budget notifications."
    }
  }
}
