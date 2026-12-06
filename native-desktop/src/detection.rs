use std::{
    sync::mpsc::{self, Receiver},
    time::{Duration, Instant},
};

use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System};

const APPLICATIONS: &[(&str, &[&str])] = &[
    ("腾讯会议", &["TencentMeeting", "wemeetapp"]),
    ("飞书 / Lark", &["Feishu", "Lark"]),
    ("钉钉", &["DingTalk"]),
    ("企业微信", &["WeCom", "WXWork"]),
    ("Zoom", &["zoom.us", "Zoom"]),
    ("Microsoft Teams", &["MSTeams", "ms-teams", "Teams"]),
    ("Webex", &["Webex", "CiscoCollabHost"]),
];

#[derive(Default)]
pub struct Detection {
    pending: Option<Receiver<Vec<&'static str>>>,
    pub observed: Vec<&'static str>,
    pub last_check: Option<String>,
    due: Option<Instant>,
}

impl Detection {
    pub fn tick(&mut self, visible: bool) {
        if let Some(result) = self.pending.as_ref().and_then(|rx| rx.try_recv().ok()) {
            self.pending = None;
            self.observed = result;
            self.last_check = Some(chrono::Local::now().format("%H:%M:%S").to_string());
        }
        if !visible || self.pending.is_some() || self.due.is_some_and(|time| time > Instant::now())
        {
            return;
        }
        self.due = Some(Instant::now() + Duration::from_secs(2));
        let (sender, receiver) = mpsc::sync_channel(1);
        self.pending = Some(receiver);
        std::thread::spawn(move || {
            let mut system = System::new();
            system.refresh_processes_specifics(
                ProcessesToUpdate::All,
                true,
                ProcessRefreshKind::new(),
            );
            let matches = match_names(
                system
                    .processes()
                    .values()
                    .filter_map(|p| p.name().to_str()),
            );
            let _ = sender.send(matches);
        });
    }
}

fn match_names<'a>(processes: impl Iterator<Item = &'a str>) -> Vec<&'static str> {
    let names: Vec<_> = processes.collect();
    APPLICATIONS
        .iter()
        .filter_map(|&(label, aliases)| {
            names
                .iter()
                .any(|name| aliases.iter().any(|alias| name.eq_ignore_ascii_case(alias)))
                .then_some(label)
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exact_allowlisted_executables_only() {
        assert_eq!(
            match_names(["lark", "Lark", "Teams Updater", "DingTalk", "zoom.us"].into_iter()),
            ["飞书 / Lark", "钉钉", "Zoom"],
        );
    }
}
