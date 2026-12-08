module "networking" {
  source = "../../modules/networking"

  name_prefix              = var.name_prefix
  environment              = var.environment
  vpc_cidr                 = var.vpc_cidr
  availability_zones       = var.availability_zones
  public_subnet_cidrs      = var.public_subnet_cidrs
  private_subnet_cidrs     = var.private_subnet_cidrs
  enable_nat_gateway       = var.enable_nat_gateway
  allowed_app_ingress_cidr = var.vpc_cidr
}

module "ecr" {
  source = "../../modules/ecr"

  name_prefix      = var.name_prefix
  environment      = var.environment
  repository_names = ["backend", "frontend"]
}

module "iam" {
  source = "../../modules/iam"

  name_prefix         = var.name_prefix
  environment         = var.environment
  aws_region          = var.aws_region
  ecr_repository_arns = module.ecr.repository_arns
  log_group_prefix    = "/nexops/${var.environment}"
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
