data "aws_iam_policy_document" "ec2_assume_role" {
  statement {
    sid     = "AllowEC2AssumeRole"
    effect  = "Allow"
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "compute" {
  name               = "${var.name_prefix}-compute-role"
  assume_role_policy = data.aws_iam_policy_document.ec2_assume_role.json

  tags = merge(var.tags, {
    Name        = "${var.name_prefix}-compute-role"
    Environment = var.environment
  })
}

locals {
  ecr_resources = length(var.ecr_repository_arns) > 0 ? var.ecr_repository_arns : [
    "arn:aws:ecr:${var.aws_region}:*:repository/${var.name_prefix}-*"
  ]
}

data "aws_iam_policy_document" "compute_least_privilege" {
  statement {
    sid    = "AllowScopedECRImagePull"
    effect = "Allow"
    actions = [
      "ecr:BatchCheckLayerAvailability",
      "ecr:GetDownloadUrlForLayer",
      "ecr:BatchGetImage"
    ]
    resources = local.ecr_resources
  }

  # ecr:GetAuthorizationToken does not support resource-level ARN scoping in AWS IAM.
  statement {
    sid       = "AllowECRAuthorizationToken"
    effect    = "Allow"
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"]
  }

  statement {
    sid    = "AllowScopedCloudWatchLogs"
    effect = "Allow"
    actions = [
      "logs:CreateLogStream",
      "logs:PutLogEvents",
      "logs:DescribeLogStreams"
    ]
    resources = [
      "arn:aws:logs:${var.aws_region}:*:log-group:${var.log_group_prefix}:*"
    ]
  }
}

resource "aws_iam_policy" "compute_least_privilege" {
  name        = "${var.name_prefix}-compute-policy"
  description = "Least-privilege ECR pull and scoped CloudWatch Logs permissions for NexOps compute"
  policy      = data.aws_iam_policy_document.compute_least_privilege.json

  tags = merge(var.tags, {
    Name        = "${var.name_prefix}-compute-policy"
    Environment = var.environment
  })
}

resource "aws_iam_role_policy_attachment" "compute" {
  role       = aws_iam_role.compute.name
  policy_arn = aws_iam_policy.compute_least_privilege.arn
}

resource "aws_iam_instance_profile" "compute" {
  name = "${var.name_prefix}-compute-profile"
  role = aws_iam_role.compute.name

  tags = merge(var.tags, {
    Name        = "${var.name_prefix}-compute-profile"
    Environment = var.environment
  })
}
