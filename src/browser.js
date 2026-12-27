// SPDX-License-Identifier: Apache-2.0
import cloud from "./studio/cloud.tf";
import secret from "./studio/secret.tf";
export const read = (name) =>
  ({ "cloud.tf": cloud, "secret.tf": secret })[name];
