# SPDX-License-Identifier: Apache-2.0
terraform {
  required_version = ">= 1.5"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "6.49.2"
    }
  }
}
variable "project" { type = string }
variable "region" { type = string }
variable "service" { type = string }
variable "runtime_account_id" { type = string }
variable "invoker_service_account_email" {
  type = string
  validation {
    condition     = can(regex("^[a-z0-9-]+@[a-z0-9-]+[.]iam[.]gserviceaccount[.]com$", var.invoker_service_account_email))
    error_message = "Supply a dedicated calling service account."
  }
}
variable "adapter_image" {
  type = string
  validation {
    condition     = can(regex("@sha256:[0-9a-f]{64}$", var.adapter_image))
    error_message = "Use an immutable approved adapter image digest."
  }
}
provider "google" {
  project = var.project
  region  = var.region
}
resource "google_service_account" "runtime" {
  account_id = var.runtime_account_id
}
resource "google_cloud_run_v2_service" "adapter" {
  name     = var.service
  location = var.region
  ingress  = "INGRESS_TRAFFIC_INTERNAL_ONLY"
  template {
    service_account = google_service_account.runtime.email
    containers {
      image = var.adapter_image
      env {
        name  = "POLICY_SHA256"
        value = filesha256("${path.module}/policy.json")
      }
      env {
        name  = "REQUESTS_PER_MINUTE"
        value = "__QUOTA__"
      }
      env {
        name  = "BUSINESS_ACCESS"
        value = "disabled"
      }
      # SECRET_ENV
    }
  }
  # SECRET_DEPENDENCY
}
resource "google_cloud_run_v2_service_iam_member" "invoke" {
  location = var.region
  name     = google_cloud_run_v2_service.adapter.name
  role     = "roles/run.invoker"
  member   = "serviceAccount:${var.invoker_service_account_email}"
}
