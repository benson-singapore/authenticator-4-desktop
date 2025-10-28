use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use argon2::{Argon2, PasswordHasher, PasswordVerifier, password_hash::{SaltString, PasswordHash}};
use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use rand::Rng;
use crate::models::AppError;

pub struct CryptoService;

impl CryptoService {
    /// Derive encryption key from master password using Argon2
    pub fn derive_key(password: &str, salt: &[u8]) -> Result<[u8; 32], AppError> {
        let mut key = [0u8; 32];
        let argon2 = Argon2::default();
        argon2
            .hash_password_into(password.as_bytes(), salt, &mut key)
            .map_err(|e| AppError::Encryption(e.to_string()))?;
        Ok(key)
    }

    /// Generate random salt
    pub fn generate_salt() -> Vec<u8> {
        let mut rng = rand::thread_rng();
        let mut salt = vec![0u8; 16];
        rng.fill(&mut salt[..]);
        salt
    }

    /// Encrypt secret using AES-256-GCM
    pub fn encrypt_secret(secret: &str, key: &[u8; 32]) -> Result<String, AppError> {
        let cipher = Aes256Gcm::new(key.into());
        let mut rng = rand::thread_rng();
        let mut nonce_bytes = [0u8; 12];
        rng.fill(&mut nonce_bytes);
        let nonce = Nonce::from(nonce_bytes);

        let ciphertext = cipher
            .encrypt(&nonce, secret.as_bytes())
            .map_err(|e| AppError::Encryption(e.to_string()))?;

        let mut encrypted = nonce_bytes.to_vec();
        encrypted.extend_from_slice(&ciphertext);

        Ok(BASE64.encode(encrypted))
    }

    /// Decrypt secret using AES-256-GCM
    pub fn decrypt_secret(encrypted: &str, key: &[u8; 32]) -> Result<String, AppError> {
        let cipher = Aes256Gcm::new(key.into());
        let encrypted_bytes = BASE64
            .decode(encrypted)
            .map_err(|e| AppError::Encryption(e.to_string()))?;

        if encrypted_bytes.len() < 12 {
            return Err(AppError::Encryption("Invalid encrypted data".to_string()));
        }

        let (nonce_bytes, ciphertext) = encrypted_bytes.split_at(12);
        let nonce_array: [u8; 12] = nonce_bytes.try_into()
            .map_err(|_| AppError::Encryption("Invalid nonce size".to_string()))?;
        let nonce = Nonce::from(nonce_array);

        let plaintext = cipher
            .decrypt(&nonce, ciphertext)
            .map_err(|e| AppError::Encryption(e.to_string()))?;

        String::from_utf8(plaintext).map_err(|e| AppError::Encryption(e.to_string()))
    }

    /// Hash password for storage
    pub fn hash_password(password: &str) -> Result<String, AppError> {
        let salt = SaltString::generate(&mut rand::thread_rng());
        let argon2 = Argon2::default();
        
        let password_hash = argon2
            .hash_password(password.as_bytes(), &salt)
            .map_err(|e| AppError::Encryption(e.to_string()))?
            .to_string();

        Ok(password_hash)
    }

    /// Verify password against hash
    pub fn verify_password(password: &str, hash: &str) -> Result<bool, AppError> {
        let parsed_hash = PasswordHash::new(hash)
            .map_err(|e| AppError::Encryption(e.to_string()))?;

        Ok(Argon2::default()
            .verify_password(password.as_bytes(), &parsed_hash)
            .is_ok())
    }
}

