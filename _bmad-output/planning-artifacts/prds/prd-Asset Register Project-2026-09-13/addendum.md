# Design details supplied with the original feature request

These details inform downstream architecture and UX work; the PRD describes the product behavior.

- The requested import flow names `UploadFile` and `ExtractDataFromUploadedFile` integrations for CSV/Excel parsing. Their availability and authorization in this project have not been verified.
- The requested route gate names `ProtectedRoute` and a platform authentication provider. The current app uses browser-local demo authentication; a production provider has not been selected.
- The originally listed request states were `submitted`, `under_review`, `manager_approval`, `it_approval`, `asset_admin_approval`, then `approved` or `rejected`. The product owner later required each Company to configure the number, roles, and order of approval steps, so these names are a sample workflow.
- The requested dashboard calls for parallel loading of Assets, Employees, Asset requests, Assignments, and Audit logs. Data-loading architecture remains an implementation decision.

## Confirmed launch integration shape and technical references

The product owner confirmed Microsoft Entra and generic OpenID Connect sign-in, read-only Intune and Jamf inventory sync, and an opt-in read-only MCP interface scoped to a Company Instance. Activation still requires that Instance's authorization. The product owner subsequently chose independent Instances, not one shared account that switches companies.

- Microsoft documents [Entra application tenancy choices](https://learn.microsoft.com/en-us/entra/identity-platform/howto-convert-app-to-be-multi-tenant) and [OAuth application types](https://learn.microsoft.com/en-us/entra/identity-platform/v2-app-types). Architecture must choose per-Instance registration, consent, and issuer handling consistent with independent Instances; a shared multitenant login is not a PRD requirement.
- [Intune managed-device listing](https://learn.microsoft.com/en-us/graph/api/intune-devices-manageddevice-list?view=graph-rest-1.0) and [Graph access configuration](https://learn.microsoft.com/en-us/intune/developer/configure-graph-api-access) cover the proposed read-only observation feed.
- [Jamf Platform API setup](https://developer.jamf.com/platform-api/reference/getting-started-with-platform-api) and [device listing](https://developer.jamf.com/platform-api/reference/get_v1-devices-1) cover the second MDM feed.
- The [MCP authorization specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization) guides audience-bound OAuth and resource authorization. Company and role checks are required for each tool call.
- External device observations should be matched by stable identifiers and surfaced for review when ambiguous. This avoids an integration silently replacing a human-confirmed Assignment or Asset status.

## Architecture choices confirmed after PRD approval

- Locally hosted installations must allow staff to sign in and use core records when the server has no internet connection. Local deployments use an offline-capable identity service; cloud deployments use a hosted identity provider through the same application identity boundary. The hosted vendor and local service implementation remain choices for the authentication stories.
- The application keeps React and adds one Node.js modular API. A shared application runtime uses a separate PostgreSQL database for each Company Instance; the small catalog routes verified Instance identities to their databases. Local, AWS, and Azure deployments use this same application design.
