// 다섯 앱(donote, dogroo, donoti, docook, doquiz) 공통 사본 - 고칠 때 다섯 곳을 같이 고친다.
// 이 파일만 앱마다 모듈 목록이 다르다. multipart, static_files 는 donote, dogroo, docook, webpush 는 donote, dogroo, donoti 에만 있다.
pub mod app;
pub mod config;
pub mod dates;
pub mod db;
pub mod js;
pub mod password;
pub mod session;
pub mod webpush;
