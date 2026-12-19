//! DSH official wallet balance (DeepSeek API key path). Read-only and never logs the key.

use serde::Serialize;
use serde_json::Value;
use std::{path::Path, time::Duration};

use super::dsh_credentials::{self, Credential};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DshBalance {
    available: bool,
    currency: String,
    total: String,
    granted: String,
    topped_up: String,
    updated_at: i64,
}

async fn query_official(key: &str) -> Result<DshBalance, String> {
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(4))
        .timeout(Duration::from_secs(8))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| "无法创建网络客户端".to_string())?;
    let response = client
        .get("https://api.deepseek.com/user/balance")
        .bearer_auth(key)
        .send()
        .await
        .map_err(|_| "无法连接 DeepSeek 官方余额接口".to_string())?;
    if !response.status().is_success() {
        return Err(format!("DeepSeek 余额接口返回 {}", response.status().as_u16()));
    }
    let value: Value = response
        .json()
        .await
        .map_err(|_| "无法解析 DeepSeek 余额返回".to_string())?;
    let wallet = value["balance_infos"]
        .as_array()
        .and_then(|items| {
            items
                .iter()
                .find(|item| item["currency"].as_str() == Some("CNY"))
                .or_else(|| items.first())
        })
        .ok_or_else(|| "DeepSeek 余额接口没有钱包信息".to_string())?;
    let amount = |key: &str| match &wallet[key] {
        Value::String(value) => value.clone(),
        Value::Number(value) => value.to_string(),
        _ => "0".to_string(),
    };
    Ok(DshBalance {
        available: value["is_available"].as_bool().unwrap_or(true),
        currency: wallet["currency"].as_str().unwrap_or("CNY").to_string(),
        total: amount("total_balance"),
        granted: amount("granted_balance"),
        topped_up: amount("topped_up_balance"),
        updated_at: super::snapshot::current_unix_millis(),
    })
}

pub(super) async fn read_balance(dsh_root: &Path) -> Result<Option<DshBalance>, String> {
    if !dsh_credentials::official_route(dsh_root) {
        return Err("检测到自定义路由，为保护密钥已跳过官方余额查询".to_string());
    }
    let Some(credential) = dsh_credentials::read(dsh_root) else {
        return Ok(None);
    };
    match credential {
        Credential::ApiKey(key) => query_official(&key).await.map(Some),
        Credential::Account(_) => Err("当前 DSH 使用账号授权，暂未接入账号余额接口".to_string()),
    }
}
