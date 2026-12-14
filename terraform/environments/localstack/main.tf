# Isolated LocalStack Community environment.
# Intentionally includes ONLY LocalStack-supported modules: networking, iam, compute, s3-backup.
# The ecr module is excluded because Amazon ECR is not supported in LocalStack Community.

module "networking" {
  source = "../../modules/networking"

  name_prefix              = var.name_prefix
  environment              = var.environment
  vpc_cidr                 = var.vpc_cidr
  availability_zones       = var.availability_zones
  public_subnet_cidrs      = var.public_subnet_cidrs
  private_subnet_cidrs     = var.private_subnet_cidrs
  enable_nat_gateway       = false
  allowed_app_ingress_cidr = var.vpc_cidr
}

module "iam" {
  source = "../../modules/iam"

  name_prefix      = var.name_prefix
  environment      = var.environment
  aws_region       = var.aws_region
  log_group_prefix = "/nexops/${var.environment}"
}

module "compute" {
  source = "../../modules/compute"

  name_prefix               = var.name_prefix
  environment               = var.environment
  ami_id                    = var.ami_id
  instance_type             = var.instance_type
  subnet_id                 = module.networking.private_subnet_ids[0]
  vpc_security_group_ids    = [module.networking.app_security_group_id]
  iam_instance_profile_name = module.iam.instance_profile_name
}

module "s3_backup" {
  source = "../../modules/s3-backup"

  name_prefix                       = var.name_prefix
  environment                       = var.environment
  bucket_suffix                     = var.backup_bucket_suffix
  enable_versioning                 = true
  enable_lifecycle                  = true
  noncurrent_version_retention_days = var.backup_retention_days
  force_destroy                     = false
}
