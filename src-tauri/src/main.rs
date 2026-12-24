#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::sync::Mutex;
use tauri::{
    webview::{NewWindowResponse, PageLoadEvent, WebviewBuilder},
    window::{Color, WindowBuilder},
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Url, Webview, WebviewUrl,
    WindowEvent,
};

const TOP: f64 = 84.0; // altura das abas + barra (igual ao CSS)
const PANEL: f64 = 300.0; // largura do painel lateral (igual ao CSS)

#[derive(Default, Clone, Copy)]
struct View {
    active: Option<u32>,
    panel: bool,
}

#[derive(Default)]
struct State(Mutex<View>);

#[derive(Clone, serde::Serialize)]
struct TabEvent {
    id: u32,
    url: Option<String>,
    title: Option<String>,
}

#[derive(Clone, serde::Serialize)]
struct Popup {
    url: String,
    incognito: bool,
}

fn label(id: u32) -> String {
    format!("tab-{id}")
}

/// Sites nunca podem abrir a origem interna do app.
fn allowed(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https" | "about" | "data" | "blob")
        && url.host_str() != Some("tauri.localhost")
        && url.host_str() != Some("ipc.localhost")
}

fn only_ui(caller: &Webview) -> Result<(), String> {
    if caller.label() == "ui" {
        Ok(())
    } else {
        Err("negado".into())
    }
}

fn layout(app: &AppHandle) {
    // copia o estado e solta o lock antes de mexer nas webviews
    let view = *app.state::<State>().0.lock().unwrap();
    let Some(window) = app.get_window("main") else {
        return;
    };
    let (Ok(size), Ok(scale)) = (window.inner_size(), window.scale_factor()) else {
        return;
    };
    let size: LogicalSize<f64> = size.to_logical(scale);

    if let Some(ui) = app.get_webview("ui") {
        let _ = ui.set_size(size);
    }
    for (name, webview) in app.webviews() {
        if name == "ui" {
            continue;
        }
        if view.active.map(label) == Some(name) {
            let side = if view.panel { PANEL } else { 0.0 };
            let _ = webview.set_position(LogicalPosition::new(0.0, TOP));
            let _ = webview.set_size(LogicalSize::new(
                (size.width - side).max(1.0),
                (size.height - TOP).max(1.0),
            ));
            let _ = webview.show();
        } else {
            let _ = webview.hide();
        }
    }
}

// Comandos async de propósito: criar webview em comando síncrono trava no Windows.
#[tauri::command]
async fn open_tab(
    app: AppHandle,
    webview: Webview,
    id: u32,
    url: String,
    incognito: bool,
) -> Result<(), String> {
    only_ui(&webview)?;
    let url: Url = url.parse().map_err(|_| "endereço inválido")?;
    if !allowed(&url) {
        return Err("endereço bloqueado".into());
    }
    if let Some(tab) = app.get_webview(&label(id)) {
        return tab.navigate(url).map_err(|e| e.to_string());
    }

    let (on_load, on_title, on_popup) = (app.clone(), app.clone(), app.clone());
    let builder = WebviewBuilder::new(label(id), WebviewUrl::External(url))
        .incognito(incognito)
        .on_navigation(allowed)
        .on_page_load(move |_, page| {
            if matches!(page.event(), PageLoadEvent::Finished) {
                let url = Some(page.url().to_string());
                let _ = on_load.emit_to(
                    "ui",
                    "tab",
                    TabEvent {
                        id,
                        url,
                        title: None,
                    },
                );
            }
        })
        .on_document_title_changed(move |_, title| {
            let _ = on_title.emit_to(
                "ui",
                "tab",
                TabEvent {
                    id,
                    url: None,
                    title: Some(title),
                },
            );
        })
        .on_new_window(move |url, _| {
            // links que abririam janela viram aba
            if matches!(url.scheme(), "http" | "https") {
                let _ = on_popup.emit_to(
                    "ui",
                    "popup",
                    Popup {
                        url: url.to_string(),
                        incognito,
                    },
                );
            }
            NewWindowResponse::Deny
        });

    let window = app.get_window("main").ok_or("sem janela")?;
    window
        .add_child(
            builder,
            LogicalPosition::new(0.0, TOP),
            LogicalSize::new(800.0, 600.0),
        )
        .map_err(|e| e.to_string())?;
    layout(&app);
    Ok(())
}

#[tauri::command]
async fn show(
    app: AppHandle,
    webview: Webview,
    active: Option<u32>,
    panel: bool,
) -> Result<(), String> {
    only_ui(&webview)?;
    *app.state::<State>().0.lock().unwrap() = View { active, panel };
    layout(&app);
    Ok(())
}

#[tauri::command]
async fn close_tab(app: AppHandle, webview: Webview, id: u32) -> Result<(), String> {
    only_ui(&webview)?;
    if let Some(tab) = app.get_webview(&label(id)) {
        tab.close().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
async fn tab_action(
    app: AppHandle,
    webview: Webview,
    id: u32,
    action: String,
) -> Result<(), String> {
    only_ui(&webview)?;
    let script = match action.as_str() {
        "back" => "history.back()",
        "forward" => "history.forward()",
        "reload" => "location.reload()",
        _ => return Err("ação desconhecida".into()),
    };
    match app.get_webview(&label(id)) {
        Some(tab) => tab.eval(script).map_err(|e| e.to_string()),
        None => Ok(()),
    }
}

fn main() {
    tauri::Builder::default()
        .manage(State::default())
        .invoke_handler(tauri::generate_handler![
            open_tab, show, close_tab, tab_action
        ])
        .setup(|app| {
            let window = WindowBuilder::new(app, "main")
                .title("Noite")
                .inner_size(1200.0, 760.0)
                .min_inner_size(640.0, 420.0)
                .background_color(Color(0, 0, 0, 255))
                .build()?;
            window.add_child(
                WebviewBuilder::new("ui", WebviewUrl::App("index.html".into())),
                LogicalPosition::new(0.0, 0.0),
                LogicalSize::new(1200.0, 760.0),
            )?;
            let handle = app.handle().clone();
            window.on_window_event(move |event| {
                if matches!(
                    event,
                    WindowEvent::Resized(_) | WindowEvent::ScaleFactorChanged { .. }
                ) {
                    layout(&handle);
                }
            });
            layout(app.handle());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("erro ao abrir o Noite");
}
