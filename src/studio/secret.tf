# SPDX-License-Identifier: Apache-2.0
variable "secret_id" { type = string }
variable "secret_version" {
  type = string
  validation {
    condition     = can(regex("^[1-9][0-9]*$", var.secret_version))
    error_message = "Pin a numeric Secret Manager version."
  }
}
resource "google_secret_manager_secret_iam_member" "read" {
  secret_id = var.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.runtime.email}"
}
