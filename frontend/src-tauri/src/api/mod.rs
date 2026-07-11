pub mod api;
pub mod commands;
pub mod ocr_commands;

pub use api::*;
// Don't re-export commands to avoid conflicts - lib.rs will import directly
