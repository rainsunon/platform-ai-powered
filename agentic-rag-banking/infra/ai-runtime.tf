# Replacement runtime. Secrets are provisioned separately into the existing vault;
# Terraform holds references, never OpenAI, Redis, messaging or encryption credentials.
resource "azapi_resource" "langgraph_agent" {
  type      = "Microsoft.Web/sites@2024-11-01"
  name      = "app-banking-agent-${var.environment_name}"
  location  = coalesce(var.app_service_location, data.azurerm_resource_group.main.location)
  parent_id = data.azurerm_resource_group.main.id
  tags      = merge(local.tags, { "azd-service-name" = "agent" })
  identity {
    type = "SystemAssigned"
  }
  body = {
    kind = "app,linux"
    properties = {
      serverFarmId = local.service_plan_id
      httpsOnly    = true
      siteConfig = {
        linuxFxVersion = "PYTHON|3.12"
        alwaysOn       = var.plan_sku != "F1"
        appCommandLine = "python -m uvicorn app.runtime.server:create_app --factory --host 0.0.0.0 --port 8088"
        appSettings = concat([
          { name = "WEBSITES_PORT", value = "8088" },
          { name = "SCM_DO_BUILD_DURING_DEPLOYMENT", value = "true" },
          { name = "DATABASE_URL", value = local.database_url_reference },
          { name = "INTERNAL_IDENTITY_SECRET", value = local.internal_identity_secret_reference },
          { name = "AUTH_INTERNAL_SECRET", value = local.auth_internal_secret_reference },
          { name = "AUTH_USERS_ENDPOINT", value = "https://${azapi_resource.identity.output.properties.defaultHostName}" },
          { name = "ACCOUNT_MCP_URL", value = "https://${azapi_resource.app["account"].output.properties.defaultHostName}/mcp/sse" },
          { name = "TRANSACTION_MCP_URL", value = "https://${azapi_resource.app["transaction"].output.properties.defaultHostName}/mcp/sse" },
          { name = "SERVICE_MCP_URL", value = "https://${azapi_resource.app["service"].output.properties.defaultHostName}/mcp/sse" },
          { name = "MCP_IDENTITY_MODE", value = "oauth" }
          ], [for setting, secret in {
            OPENAI_API_KEY          = "openai-api-key"
            REDIS_URL               = "redis-url"
            OUTREACH_ENCRYPTION_KEY = "outreach-encryption-key"
          } : { name = setting, value = "@Microsoft.KeyVault(SecretUri=${azurerm_key_vault.secrets.vault_uri}secrets/${secret}/)" }]
        )
      }
    }
  }
  response_export_values = ["properties.defaultHostName", "identity.principalId"]
}

resource "azurerm_role_assignment" "langgraph_agent_secrets" {
  scope                = azurerm_key_vault.secrets.id
  role_definition_name = "Key Vault Secrets User"
  principal_id         = azapi_resource.langgraph_agent.output.identity.principalId
}

resource "azapi_resource" "postgres_vector_allowlist" {
  type      = "Microsoft.DBforPostgreSQL/flexibleServers/configurations@2024-08-01"
  parent_id = azapi_resource.postgres_server.id
  name      = "azure.extensions"
  body = { properties = { value = "VECTOR", source = "user-override" } }
}

output "AZURE_AGENT_APP_NAME" {
  value = azapi_resource.langgraph_agent.name
}
