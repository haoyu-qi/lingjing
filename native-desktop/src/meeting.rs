#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Route {
    Local,
    Server,
}

impl Route {
    pub fn for_quota(participants: u16) -> Option<Self> {
        match participants {
            1..=9 => Some(Self::Local),
            10..=200 => Some(Self::Server),
            _ => None,
        }
    }

    pub fn title(self) -> &'static str {
        match self {
            Self::Local => "局域网直连",
            Self::Server => "服务会议",
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_threshold_between_nine_and_ten() {
        assert_eq!(Route::for_quota(0), None);
        assert_eq!(Route::for_quota(1), Some(Route::Local));
        assert_eq!(Route::for_quota(9), Some(Route::Local));
        assert_eq!(Route::for_quota(10), Some(Route::Server));
        assert_eq!(Route::for_quota(200), Some(Route::Server));
        assert_eq!(Route::for_quota(201), None);
    }
}
