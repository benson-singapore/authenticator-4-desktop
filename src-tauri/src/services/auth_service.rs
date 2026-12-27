use base32::Alphabet;
use crate::models::AppError;
use std::time::{SystemTime, UNIX_EPOCH};
use hmac::{Hmac, Mac};
use sha1::Sha1;

pub struct AuthService;

impl AuthService {
    /// Generate TOTP code from secret
    pub fn generate_totp(secret: &str) -> Result<String, AppError> {
        let key = Self::base32_decode(secret)?;
        
        // 获取当前时间戳
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|e| AppError::TotpError(e.to_string()))?
            .as_secs();
        
        // 计算时间计数器（30秒为一个周期）
        let counter = now / 30;
        let counter_bytes = counter.to_be_bytes();
        
        // 使用 HMAC-SHA1 生成哈希
        type HmacSha1 = Hmac<Sha1>;
        let mut mac = HmacSha1::new_from_slice(&key)
            .map_err(|e| AppError::TotpError(format!("HMAC error: {}", e)))?;
        mac.update(&counter_bytes);
        let result = mac.finalize();
        let digest = result.into_bytes();
        
        // 动态截断
        let offset = (digest[digest.len() - 1] & 0x0f) as usize;
        
        let binary = ((digest[offset] & 0x7f) as u32) << 24
            | (digest[offset + 1] as u32) << 16
            | (digest[offset + 2] as u32) << 8
            | (digest[offset + 3] as u32);
        
        // 生成 6 位数字
        let code = binary % 1_000_000;
        let formatted = format!("{:06}", code);
        
        Ok(formatted)
    }

    /// Get current TOTP code and remaining seconds
    pub fn get_current_totp_with_time(secret: &str) -> Result<(String, u32), AppError> {
        let code = Self::generate_totp(secret)?;
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|e| AppError::TotpError(e.to_string()))?
            .as_secs();
        let remaining = 30 - (now % 30) as u32;
        Ok((code, remaining))
    }

    /// Decode Base32 string
    fn base32_decode(s: &str) -> Result<Vec<u8>, AppError> {
        // Remove spaces and convert to uppercase
        let clean = s.replace(' ', "").to_uppercase();
        
        if clean.is_empty() {
            return Err(AppError::InvalidSecret);
        }
        let result = base32::decode(Alphabet::RFC4648 { padding: false }, &clean)
            .filter(|bytes| !bytes.is_empty())
            .ok_or(AppError::InvalidSecret)?;
        
        Ok(result)
    }

    /// Encode the stored key bytes as unpadded Base32 for authenticator apps.
    pub fn canonical_secret(secret: &str) -> Result<String, AppError> {
        let bytes = Self::base32_decode(secret)?;
        Ok(base32::encode(Alphabet::RFC4648 { padding: false }, &bytes))
    }

    /// Parse otpauth:// URI
    pub fn parse_otpauth_uri(uri: &str) -> Result<(String, String, Option<String>), AppError> {
        if !uri.starts_with("otpauth://totp/") {
            return Err(AppError::TotpError("Invalid OTPAuth URI".to_string()));
        }

        let url = url::Url::parse(uri)
            .map_err(|e| AppError::TotpError(e.to_string()))?;

        let secret = url
            .query_pairs()
            .find(|(key, _)| key == "secret")
            .map(|(_, value)| value.to_string())
            .ok_or_else(|| AppError::TotpError("Missing secret in URI".to_string()))?;

        let issuer = url
            .query_pairs()
            .find(|(key, _)| key == "issuer")
            .map(|(_, value)| value.to_string());

        let account_name = url
            .path()
            .trim_start_matches('/')
            .split(':')
            .last()
            .unwrap_or("")
            .to_string();

        Ok((secret, account_name, issuer))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_totp_generation() {
        let secret = "JBSWY3DPEHPK3PXP";
        let result = AuthService::generate_totp(secret);
        assert!(result.is_ok());
        let code = result.unwrap();
        assert_eq!(code.len(), 6);
    }

    #[test]
    fn test_base32_decode() {
        let secret = "JBSWY3DPEHPK3PXP";
        let result = AuthService::base32_decode(secret);
        assert!(result.is_ok());
    }
}

