//! Secret storage boundary. Production adapters can implement `SecretStore` using
//! the platform credential manager; tests use `FakeSecretStore` and never touch OS state.
use std::collections::HashMap;

pub trait SecretStore {
    type Error;
    fn set(&mut self, account: &str, secret: &str) -> Result<(), Self::Error>;
    fn get(&self, account: &str) -> Result<Option<String>, Self::Error>;
    fn delete(&mut self, account: &str) -> Result<(), Self::Error>;
}

#[derive(Default, Debug)]
pub struct FakeSecretStore {
    values: HashMap<String, String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SecretError {
    EmptyAccount,
    EmptySecret,
}

impl SecretStore for FakeSecretStore {
    type Error = SecretError;
    fn set(&mut self, account: &str, secret: &str) -> Result<(), Self::Error> {
        if account.is_empty() {
            return Err(SecretError::EmptyAccount);
        }
        if secret.is_empty() {
            return Err(SecretError::EmptySecret);
        }
        self.values.insert(account.to_owned(), secret.to_owned());
        Ok(())
    }
    fn get(&self, account: &str) -> Result<Option<String>, Self::Error> {
        if account.is_empty() {
            return Err(SecretError::EmptyAccount);
        }
        Ok(self.values.get(account).cloned())
    }
    fn delete(&mut self, account: &str) -> Result<(), Self::Error> {
        if account.is_empty() {
            return Err(SecretError::EmptyAccount);
        }
        self.values.remove(account);
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn round_trip_and_delete() {
        let mut s = FakeSecretStore::default();
        assert_eq!(s.get("openai").unwrap(), None);
        s.set("openai", "sk-test").unwrap();
        assert_eq!(s.get("openai").unwrap().as_deref(), Some("sk-test"));
        s.delete("openai").unwrap();
        assert_eq!(s.get("openai").unwrap(), None);
    }
    #[test]
    fn rejects_invalid_values() {
        let mut s = FakeSecretStore::default();
        assert_eq!(s.set("", "x"), Err(SecretError::EmptyAccount));
        assert_eq!(s.set("a", ""), Err(SecretError::EmptySecret));
    }
}
