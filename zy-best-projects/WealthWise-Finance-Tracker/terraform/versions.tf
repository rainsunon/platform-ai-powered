terraform {
  required_version = ">= 1.5"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    coralogix = {
      source  = "coralogix/coralogix"
      version = "~> 2.0"
    }
  }
}
