export const renderSettingsHtml = (token: string): string => {
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>NetSuite MCP Settings</title>
    <style>
        :root {
            --bg-primary: #0f172a;
            --bg-secondary: #1e293b;
            --bg-tertiary: #334155;
            --bg-card: #1e293b;
            --border-color: #334155;
            --text-primary: #f8fafc;
            --text-secondary: #94a3b8;
            --text-muted: #64748b;
            --accent: #3b82f6;
            --accent-hover: #2563eb;
            --success: #10b981;
            --success-bg: rgba(16, 185, 129, 0.12);
            --warning: #f59e0b;
            --warning-bg: rgba(245, 158, 11, 0.12);
            --danger: #ef4444;
            --danger-bg: rgba(239, 68, 68, 0.12);
        }
        * {
            box-sizing: border-box;
        }
        body {
            margin: 0;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            background: var(--bg-primary);
            color: var(--text-primary);
            min-height: 100vh;
            display: flex;
            flex-direction: column;
        }
        header {
            background: var(--bg-secondary);
            border-bottom: 1px solid var(--border-color);
            padding: 16px 28px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            position: sticky;
            top: 0;
            z-index: 20;
        }
        .brand {
            display: flex;
            flex-direction: column;
            gap: 4px;
        }
        .brand h1 {
            margin: 0;
            font-size: 1.25rem;
            font-weight: 600;
            display: flex;
            align-items: center;
            gap: 10px;
        }
        .brand .config-path {
            font-size: 0.78rem;
            color: var(--text-secondary);
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        }
        .header-actions {
            display: flex;
            align-items: center;
            gap: 12px;
        }
        .unsaved-pill {
            font-size: 0.78rem;
            padding: 4px 10px;
            border-radius: 999px;
            background: var(--warning-bg);
            color: var(--warning);
            border: 1px solid rgba(245, 158, 11, 0.35);
            display: none;
        }
        .unsaved-pill.visible {
            display: inline-block;
        }
        .conn-pill {
            font-size: 0.76rem;
            padding: 4px 10px;
            border-radius: 999px;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            border: 1px solid var(--border-color);
            background: rgba(15, 23, 42, 0.5);
            color: var(--text-secondary);
        }
        .conn-dot {
            width: 8px;
            height: 8px;
            border-radius: 50%;
            background: var(--success);
            display: inline-block;
        }
        .conn-pill.offline {
            background: var(--danger-bg);
            border-color: rgba(239, 68, 68, 0.4);
            color: #fca5a5;
        }
        .conn-pill.offline .conn-dot {
            background: var(--danger);
        }
        .btn {
            padding: 8px 16px;
            border-radius: 6px;
            border: 1px solid var(--border-color);
            background: var(--bg-tertiary);
            color: var(--text-primary);
            font-size: 0.875rem;
            font-weight: 500;
            cursor: pointer;
            transition: all 0.15s ease;
            display: inline-flex;
            align-items: center;
            gap: 6px;
        }
        .btn:hover:not(:disabled) {
            background: #475569;
        }
        .btn:disabled {
            opacity: 0.5;
            cursor: not-allowed;
        }
        .btn-primary {
            background: var(--accent);
            border-color: var(--accent);
            color: #fff;
        }
        .btn-primary:hover:not(:disabled) {
            background: var(--accent-hover);
        }
        .btn-danger {
            background: var(--danger-bg);
            border-color: rgba(239, 68, 68, 0.4);
            color: #fca5a5;
        }
        .btn-danger:hover:not(:disabled) {
            background: rgba(239, 68, 68, 0.25);
        }
        .btn-sm {
            padding: 5px 10px;
            font-size: 0.78rem;
        }
        .tabs-bar {
            background: var(--bg-secondary);
            border-bottom: 1px solid var(--border-color);
            padding: 0 28px;
            display: flex;
            gap: 24px;
        }
        .tab-btn {
            background: none;
            border: none;
            color: var(--text-secondary);
            padding: 12px 4px;
            font-size: 0.92rem;
            font-weight: 500;
            cursor: pointer;
            border-bottom: 2px solid transparent;
            transition: all 0.15s;
        }
        .tab-btn:hover {
            color: var(--text-primary);
        }
        .tab-btn.active {
            color: var(--accent);
            border-bottom-color: var(--accent);
        }
        .banner {
            margin: 16px 28px 0;
            padding: 12px 16px;
            border-radius: 8px;
            font-size: 0.875rem;
            display: none;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
        }
        .banner.visible {
            display: flex;
        }
        .banner.success {
            background: var(--success-bg);
            border: 1px solid rgba(16, 185, 129, 0.35);
            color: #6ee7b7;
        }
        .banner.error {
            background: var(--danger-bg);
            border: 1px solid rgba(239, 68, 68, 0.35);
            color: #fca5a5;
        }
        main {
            flex: 1;
            padding: 24px 28px 48px;
            max-width: 1280px;
            width: 100%;
            margin: 0 auto;
        }
        .tab-panel {
            display: none;
        }
        .tab-panel.active {
            display: block;
        }
        /* Environments Layout */
        .env-layout {
            display: grid;
            grid-template-columns: 280px 1fr;
            gap: 24px;
            align-items: start;
        }
        .env-sidebar {
            background: var(--bg-card);
            border: 1px solid var(--border-color);
            border-radius: 10px;
            overflow: hidden;
        }
        .env-sidebar-header {
            padding: 14px 16px;
            border-bottom: 1px solid var(--border-color);
            display: flex;
            align-items: center;
            justify-content: space-between;
        }
        .env-sidebar-header h2 {
            margin: 0;
            font-size: 0.95rem;
            font-weight: 600;
        }
        .env-list {
            list-style: none;
            margin: 0;
            padding: 8px;
            display: flex;
            flex-direction: column;
            gap: 4px;
        }
        .env-item {
            padding: 10px 12px;
            border-radius: 6px;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: space-between;
            transition: background 0.12s;
            border: 1px solid transparent;
        }
        .env-item:hover {
            background: rgba(255, 255, 255, 0.04);
        }
        .env-item.selected {
            background: rgba(59, 130, 246, 0.14);
            border-color: rgba(59, 130, 246, 0.4);
        }
        .env-item-name {
            font-weight: 500;
            font-size: 0.9rem;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .badge {
            font-size: 0.7rem;
            padding: 2px 8px;
            border-radius: 999px;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.03em;
        }
        .badge-active {
            background: var(--success-bg);
            color: #34d399;
            border: 1px solid rgba(16, 185, 129, 0.35);
        }
        .badge-warning {
            background: var(--warning-bg);
            color: #fcd34d;
            border: 1px solid rgba(245, 158, 11, 0.35);
        }
        .badge-destructive {
            background: var(--danger-bg);
            color: #fca5a5;
            border: 1px solid rgba(239, 68, 68, 0.3);
        }
        .badge-sdf {
            background: rgba(139, 92, 246, 0.15);
            color: #c4b5fd;
            border: 1px solid rgba(139, 92, 246, 0.35);
        }
        .badge-override {
            background: rgba(59, 130, 246, 0.15);
            color: #93c5fd;
            border: 1px solid rgba(59, 130, 246, 0.35);
        }
        .badge-muted {
            background: rgba(15, 23, 42, 0.55);
            color: var(--text-secondary);
            border: 1px solid rgba(148, 163, 184, 0.22);
            text-transform: none;
            font-weight: 500;
        }
        .env-active-switcher {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            padding: 3px 6px 3px 10px;
            border-radius: 8px;
            background: rgba(16, 185, 129, 0.1);
            border: 1px solid rgba(16, 185, 129, 0.35);
        }
        .env-active-switcher-label {
            color: #34d399;
            font-size: 0.74rem;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.03em;
            display: inline-flex;
            align-items: center;
            gap: 4px;
        }
        .env-inactive-switcher {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            padding: 3px 6px 3px 10px;
            border-radius: 8px;
            background: rgba(15, 23, 42, 0.55);
            border: 1px solid var(--border-color);
        }
        .env-switcher-divider {
            width: 1px;
            height: 15px;
            background: rgba(148, 163, 184, 0.25);
        }
        .env-switcher-sublabel {
            font-size: 0.75rem;
            color: var(--text-secondary);
            font-weight: 500;
        }
        .env-header-profile-select {
            width: auto;
            min-width: 120px;
            padding: 3px 8px;
            border-radius: 5px;
            border: 1px solid rgba(148, 163, 184, 0.3);
            background: rgba(15, 23, 42, 0.8);
            color: var(--text-primary);
            font-size: 0.8rem;
            font-weight: 600;
            cursor: pointer;
            outline: none;
        }
        .env-header-profile-select:hover,
        .env-header-profile-select:focus {
            border-color: var(--accent);
        }
        .env-subtabs {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 10px;
            margin: 18px -24px -20px;
            padding: 14px 20px 0;
            background: #080d1a;
            box-shadow: inset 0 4px 10px rgba(0, 0, 0, 0.35);
            border-top: 1px solid #334155;
            border-bottom: 1px solid #3b82f6;
        }
        .env-subtab-btn {
            position: relative;
            top: 1px;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 6px;
            padding: 11px 12px 12px;
            border-radius: 9px 9px 0 0;
            border: 1px solid #334155;
            border-bottom: 1px solid #3b82f6;
            background: #131c2e;
            color: #94a3b8;
            font-size: 0.88rem;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.15s ease;
            min-width: 0;
            overflow: hidden;
        }
        .env-subtab-title-line {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 7px;
            max-width: 100%;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .env-subtab-badge-line {
            display: flex;
            align-items: center;
            justify-content: center;
            max-width: 100%;
        }
        .env-subtab-btn:hover:not(.active) {
            color: var(--text-primary);
            background: #1a2740;
            border-color: #475569;
            border-bottom-color: #3b82f6;
        }
        .env-subtab-btn.active {
            background: linear-gradient(180deg, rgba(59, 130, 246, 0.24) 0%, var(--bg-card) 85%);
            border-color: #3b82f6;
            border-top: 3px solid #60a5fa;
            border-bottom-color: var(--bg-card);
            color: #ffffff;
            box-shadow: 0 -3px 12px rgba(59, 130, 246, 0.18);
        }
        .env-subtab-btn svg {
            width: 15px;
            height: 15px;
            stroke: currentColor;
            fill: none;
            stroke-width: 2;
            stroke-linecap: round;
            stroke-linejoin: round;
            flex-shrink: 0;
            color: #64748b;
        }
        .env-subtab-btn:hover:not(.active) svg {
            color: #93c5fd;
        }
        .env-subtab-btn.active svg {
            color: #60a5fa;
        }
        .env-workspace-card {
            padding-bottom: 24px;
            overflow: hidden;
        }
        .env-tab-body {
            padding-top: 22px;
        }
        .env-header-second-row {
            margin-top: 12px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            flex-wrap: wrap;
        }
        .env-header-meta-group {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;
        }
        .env-summary-pill.clickable-pill {
            cursor: pointer;
            transition: border-color 0.15s, background 0.15s;
        }
        .env-summary-pill.clickable-pill:hover {
            border-color: rgba(59, 130, 246, 0.5);
            background: rgba(30, 41, 59, 0.8);
        }
        .card {
            background: var(--bg-card);
            border: 1px solid var(--border-color);
            border-radius: 10px;
            padding: 20px 24px;
            margin-bottom: 20px;
        }
        .card-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 18px;
            padding-bottom: 14px;
            border-bottom: 1px solid var(--border-color);
            flex-wrap: wrap;
            gap: 12px;
        }
        .card-header h3 {
            margin: 0;
            font-size: 1.05rem;
            font-weight: 600;
        }
        .card-header p {
            margin: 4px 0 0;
            font-size: 0.83rem;
            color: var(--text-secondary);
        }
        .form-grid {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
            gap: 16px 20px;
        }
        .form-field {
            display: flex;
            flex-direction: column;
            gap: 6px;
        }
        .form-field label {
            font-size: 0.84rem;
            font-weight: 500;
            color: var(--text-primary);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
        }
        .form-field .req {
            color: var(--danger);
            margin-left: 2px;
        }
        .input-wrap {
            position: relative;
            display: flex;
            align-items: center;
        }
        input[type="text"],
        input[type="password"],
        select {
            width: 100%;
            padding: 9px 12px;
            border-radius: 6px;
            border: 1px solid var(--border-color);
            background: var(--bg-primary);
            color: var(--text-primary);
            font-size: 0.875rem;
            outline: none;
            transition: border-color 0.15s;
        }
        input[type="text"]:focus,
        input[type="password"]:focus,
        select:focus {
            border-color: var(--accent);
        }
        .input-wrap.has-secret input {
            padding-right: 58px;
        }
        .secret-toggle {
            position: absolute;
            right: 8px;
            background: rgba(15, 23, 42, 0.85);
            border-radius: 4px;
            border: none;
            color: var(--text-secondary);
            font-size: 0.75rem;
            cursor: pointer;
            padding: 4px 6px;
        }
        .secret-toggle:hover {
            color: var(--text-primary);
        }
        .form-field.full-width {
            grid-column: 1 / -1;
        }
        .env-summary-pills {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 8px;
            margin-top: 8px;
        }
        .env-summary-pill {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 4px 10px;
            border-radius: 6px;
            background: rgba(15, 23, 42, 0.6);
            border: 1px solid var(--border-color);
            font-size: 0.78rem;
            color: var(--text-secondary);
        }
        .env-summary-pill strong {
            color: var(--text-primary);
            font-weight: 600;
        }
        .env-subsection {
            margin-top: 18px;
            padding-top: 18px;
            border-top: 1px solid var(--border-color);
        }
        .env-subsection-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 14px;
            gap: 12px;
            flex-wrap: wrap;
        }
        .env-subsection-title {
            font-size: 0.88rem;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.04em;
            color: var(--text-secondary);
            margin: 0;
        }
        .auth-type-box {
            padding: 14px 16px;
            border-radius: 8px;
            background: rgba(59, 130, 246, 0.08);
            border: 1px solid rgba(59, 130, 246, 0.3);
            margin-bottom: 16px;
        }
        .env-header-top-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            flex-wrap: wrap;
        }
        .env-header-title-group {
            display: flex;
            align-items: center;
            gap: 10px;
            flex-wrap: wrap;
        }
        .env-header-title-group h3 {
            margin: 0;
            font-size: 1.08rem;
            font-weight: 600;
        }
        .env-header-actions {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;
            margin-left: auto;
        }
        .env-drawer-toggle-row {
            margin-top: 12px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
        }
        .btn-drawer-toggle {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            padding: 7px 14px;
            border-radius: 7px;
            font-size: 0.82rem;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.15s ease;
            background: rgba(59, 130, 246, 0.1);
            border: 1px solid rgba(59, 130, 246, 0.45);
            color: #93c5fd;
        }
        .btn-drawer-toggle:hover {
            background: rgba(59, 130, 246, 0.2);
            border-color: var(--accent);
            color: #fff;
        }
        .btn-drawer-toggle.is-open {
            background: var(--accent);
            border-color: var(--accent);
            color: #fff;
            box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.22);
        }
        .btn-drawer-toggle svg {
            width: 15px;
            height: 15px;
            stroke: currentColor;
            fill: none;
            stroke-width: 2;
            stroke-linecap: round;
            stroke-linejoin: round;
            flex-shrink: 0;
        }
        .env-credentials-drawer {
            margin-top: 16px;
            padding: 18px 20px;
            border-radius: 8px;
            background: rgba(15, 23, 42, 0.45);
            border: 1px solid rgba(59, 130, 246, 0.35);
            border-left: 3px solid var(--accent);
        }
        .help-text {
            font-size: 0.76rem;
            color: var(--text-secondary);
            line-height: 1.35;
        }
        /* Database Status Boxes */
        .db-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
            gap: 16px;
        }
        .db-box {
            padding: 16px;
            border-radius: 8px;
            background: rgba(15, 23, 42, 0.55);
            border: 1px solid var(--border-color);
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            gap: 14px;
        }
        .db-box-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
        }
        .db-box-title {
            font-weight: 600;
            font-size: 0.92rem;
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .db-meta {
            font-size: 0.8rem;
            color: var(--text-secondary);
            line-height: 1.45;
        }
        .db-actions {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            flex-wrap: nowrap;
        }
        .db-actions .btn {
            white-space: nowrap;
        }
        .db-actions-group {
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .btn-ghost {
            background: rgba(15, 23, 42, 0.45);
            border-color: rgba(148, 163, 184, 0.25);
            color: var(--text-secondary);
        }
        .btn-ghost:hover:not(:disabled) {
            background: rgba(51, 65, 85, 0.55);
            border-color: rgba(148, 163, 184, 0.45);
            color: var(--text-primary);
        }
        .btn-icon-svg {
            width: 13px;
            height: 13px;
            stroke: currentColor;
            stroke-width: 2;
            fill: none;
            stroke-linecap: round;
            stroke-linejoin: round;
            flex-shrink: 0;
        }
        @keyframes spin {
            to { transform: rotate(360deg); }
        }
        .spin-svg {
            animation: spin 1s linear infinite;
        }
        .progress-wrap {
            margin-top: 8px;
            display: flex;
            flex-direction: column;
            gap: 6px;
        }
        .progress-track {
            width: 100%;
            height: 8px;
            background: var(--bg-tertiary);
            border-radius: 999px;
            overflow: hidden;
        }
        .progress-fill {
            height: 100%;
            background: var(--accent);
            transition: width 0.25s ease;
        }
        /* Profile Bar */
        .profile-bar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 12px;
            padding: 12px 14px;
            background: rgba(15, 23, 42, 0.65);
            border: 1px solid var(--border-color);
            border-radius: 8px;
            margin-bottom: 16px;
        }
        .profile-selector-group {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;
        }
        .profile-select {
            width: auto;
            min-width: 190px;
            max-width: 280px;
            padding: 6px 12px;
            border-radius: 6px;
            border: 1px solid var(--border-color);
            background: var(--bg-secondary);
            color: var(--text-primary);
            font-size: 0.84rem;
            font-weight: 500;
            cursor: pointer;
            outline: none;
            transition: border-color 0.15s;
        }
        .profile-select:hover {
            border-color: #475569;
        }
        .profile-select:focus {
            border-color: var(--accent);
        }
        .preset-chips {
            display: flex;
            align-items: center;
            gap: 6px;
            flex-wrap: wrap;
            margin-bottom: 16px;
        }
        .preset-label {
            font-size: 0.78rem;
            color: var(--text-secondary);
            margin-right: 4px;
        }
        /* Toggles */
        .toggle-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 12px 14px;
            border-radius: 8px;
            background: rgba(15, 23, 42, 0.55);
            border: 1px solid var(--border-color);
            margin-bottom: 10px;
            gap: 16px;
        }
        .toggle-info {
            display: flex;
            flex-direction: column;
            gap: 3px;
        }
        .toggle-title {
            font-size: 0.9rem;
            font-weight: 500;
            display: flex;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;
        }
        .toggle-desc {
            font-size: 0.79rem;
            color: var(--text-secondary);
        }
        .toggle-note {
            font-size: 0.76rem;
            color: var(--warning);
            margin-top: 2px;
        }
        .switch {
            position: relative;
            display: inline-block;
            width: 42px;
            height: 23px;
            flex-shrink: 0;
        }
        .switch input {
            opacity: 0;
            width: 0;
            height: 0;
        }
        .slider {
            position: absolute;
            cursor: pointer;
            inset: 0;
            background-color: #475569;
            transition: .2s;
            border-radius: 23px;
        }
        .slider:before {
            position: absolute;
            content: "";
            height: 17px;
            width: 17px;
            left: 3px;
            bottom: 3px;
            background-color: white;
            transition: .2s;
            border-radius: 50%;
        }
        input:checked + .slider {
            background-color: var(--accent);
        }
        input:checked + .slider.danger-on {
            background-color: var(--warning);
        }
        input:disabled + .slider {
            opacity: 0.45;
            cursor: not-allowed;
        }
        input:checked + .slider:before {
            transform: translateX(19px);
        }
        /* Category cards & expandable individual tools */
        .categories-grid {
            display: flex;
            flex-direction: column;
            gap: 16px;
            margin-top: 14px;
        }
        .tool-section {
            border: 1px solid #334155;
            border-left: 4px solid #475569;
            border-radius: 10px;
            background: #162032;
            box-shadow: 0 2px 6px rgba(0, 0, 0, 0.22);
            overflow: hidden;
            transition: border-color 0.15s ease, background 0.15s ease;
        }
        .tool-section.cat-enabled {
            border-color: rgba(59, 130, 246, 0.45);
            border-left-color: #10b981;
            background: #1a273d;
        }
        .tool-section.cat-blocked {
            border-color: rgba(239, 68, 68, 0.4);
            border-left-color: #ef4444;
            background: rgba(23, 30, 46, 0.7);
            opacity: 0.85;
        }
        .tool-section-header {
            padding: 14px 18px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 14px;
            cursor: pointer;
            user-select: none;
            transition: background 0.12s ease;
        }
        .tool-section-header:hover {
            background: rgba(255, 255, 255, 0.03);
        }
        .tool-section-title-wrap {
            display: flex;
            flex-direction: column;
            gap: 4px;
            flex: 1;
            min-width: 240px;
        }
        .tool-section-title-line {
            display: flex;
            align-items: center;
            gap: 10px;
            flex-wrap: wrap;
        }
        .cat-chevron {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 18px;
            height: 18px;
            font-size: 0.72rem;
            color: var(--text-secondary);
            transition: transform 0.15s ease, color 0.15s ease;
        }
        .tool-section.is-open .cat-chevron {
            transform: rotate(90deg);
            color: var(--text-primary);
        }
        .tool-section-title {
            font-size: 0.96rem;
            font-weight: 600;
            color: var(--text-primary);
        }
        .count-pill {
            font-size: 0.73rem;
            font-weight: 600;
            padding: 2px 9px;
            border-radius: 999px;
            background: rgba(15, 23, 42, 0.65);
            border: 1px solid rgba(148, 163, 184, 0.25);
            color: var(--text-secondary);
        }
        .count-pill.has-active {
            background: rgba(16, 185, 129, 0.14);
            border-color: rgba(16, 185, 129, 0.35);
            color: #6ee7b7;
        }
        .tool-section-desc {
            font-size: 0.8rem;
            color: var(--text-secondary);
            padding-left: 28px;
        }
        .tool-section-actions {
            display: flex;
            align-items: center;
            gap: 14px;
            flex-shrink: 0;
        }
        .tool-section-body {
            background: #0b1120;
            border-top: 1px solid rgba(51, 65, 85, 0.75);
            padding: 4px 0;
            display: none;
            flex-direction: column;
        }
        .tool-section.is-open .tool-section-body {
            display: flex;
        }
        .tool-list-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
            padding: 10px 18px 10px 44px;
            border-bottom: 1px solid rgba(51, 65, 85, 0.45);
            transition: background 0.12s ease;
        }
        .tool-list-row:last-child {
            border-bottom: none;
        }
        .tool-list-row:hover {
            background: rgba(30, 41, 59, 0.45);
        }
        .tool-list-row.locked {
            opacity: 0.62;
        }
        .tool-list-row .toggle-desc {
            font-size: 0.77rem;
            color: #8295b0;
            display: -webkit-box;
            -webkit-line-clamp: 2;
            -webkit-box-orient: vertical;
            overflow: hidden;
        }
        .row-controls {
            display: flex;
            align-items: center;
            gap: 14px;
            flex-shrink: 0;
        }
        .block-pill {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 4px 10px;
            border-radius: 6px;
            border: 1px solid var(--border-color);
            background: rgba(15, 23, 42, 0.55);
            color: var(--text-secondary);
            font-size: 0.76rem;
            font-weight: 500;
            cursor: pointer;
            user-select: none;
            transition: all 0.15s ease;
        }
        .block-pill:hover {
            border-color: rgba(239, 68, 68, 0.45);
            color: var(--text-primary);
        }
        .block-pill.active {
            background: var(--danger-bg);
            border-color: rgba(239, 68, 68, 0.5);
            color: #fca5a5;
        }
        .block-pill.disabled-pill {
            opacity: 0.5;
            cursor: not-allowed;
        }
        .block-pill input[type="checkbox"] {
            margin: 0;
            accent-color: var(--danger);
            cursor: inherit;
        }
        .exception-pill {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 4px 10px;
            border-radius: 6px;
            border: 1px solid rgba(245, 158, 11, 0.35);
            background: rgba(15, 23, 42, 0.55);
            color: var(--text-secondary);
            font-size: 0.76rem;
            font-weight: 500;
            cursor: pointer;
            user-select: none;
            transition: all 0.15s ease;
        }
        .exception-pill:hover {
            border-color: rgba(245, 158, 11, 0.65);
            color: #fcd34d;
        }
        .exception-pill.active {
            background: var(--warning-bg);
            border-color: rgba(245, 158, 11, 0.65);
            color: #fcd34d;
        }
        .exception-pill.disabled-pill {
            opacity: 0.5;
            cursor: not-allowed;
        }
        .exception-pill input[type="checkbox"] {
            margin: 0;
            accent-color: var(--warning);
            cursor: inherit;
        }
        .guardrail-exception-box {
            margin-top: 6px;
            padding: 7px 10px;
            border-radius: 6px;
            background: rgba(245, 158, 11, 0.1);
            border: 1px solid rgba(245, 158, 11, 0.35);
            color: #fcd34d;
            font-size: 0.77rem;
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 8px;
        }
        .guardrail-exception-box code {
            color: #fde68a;
            background: rgba(15, 23, 42, 0.55);
            padding: 1px 5px;
            border-radius: 4px;
        }
        .context-warning-box {
            padding: 10px 14px;
            border-radius: 8px;
            font-size: 0.82rem;
            margin-bottom: 14px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
        }
        .context-warning-box.optimal {
            background: var(--success-bg);
            border: 1px solid rgba(16, 185, 129, 0.35);
            color: #6ee7b7;
        }
        .context-warning-box.heavy {
            background: var(--warning-bg);
            border: 1px solid rgba(245, 158, 11, 0.4);
            color: #fcd34d;
        }
        .empty-state {
            text-align: center;
            padding: 48px 24px;
            background: var(--bg-card);
            border: 1px dashed var(--border-color);
            border-radius: 10px;
        }
        .empty-state h3 {
            margin: 0 0 8px;
            font-size: 1.1rem;
        }
        .empty-state p {
            margin: 0 0 20px;
            color: var(--text-secondary);
            font-size: 0.9rem;
        }
        .test-result {
            margin-top: 12px;
            padding: 10px 14px;
            border-radius: 6px;
            font-size: 0.83rem;
            display: none;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
        }
        .test-result.visible {
            display: flex;
        }
        .test-result-dismiss {
            background: none;
            border: none;
            color: inherit;
            opacity: 0.7;
            cursor: pointer;
            padding: 2px 6px;
            border-radius: 4px;
            font-size: 0.85rem;
            line-height: 1;
            flex-shrink: 0;
            transition: opacity 0.15s, background 0.15s;
        }
        .test-result-dismiss:hover {
            opacity: 1;
            background: rgba(255, 255, 255, 0.1);
        }
        .test-result.ok {
            background: var(--success-bg);
            border: 1px solid rgba(16, 185, 129, 0.35);
            color: #6ee7b7;
        }
        .test-result.err {
            background: var(--danger-bg);
            border: 1px solid rgba(239, 68, 68, 0.35);
            color: #fca5a5;
        }
        .restlet-outdated-banner {
            margin-top: 12px;
            padding: 12px 16px;
            border-radius: 8px;
            background: var(--danger-bg);
            border: 1px solid rgba(239, 68, 68, 0.45);
            color: #fca5a5;
            font-size: 0.84rem;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 14px;
            flex-wrap: wrap;
        }
        .restlet-outdated-info {
            display: flex;
            flex-direction: column;
            gap: 4px;
            flex: 1;
            min-width: 240px;
        }
        .restlet-outdated-title {
            font-weight: 600;
            color: #fecaca;
            display: flex;
            align-items: center;
            gap: 8px;
            font-size: 0.88rem;
        }
        .restlet-outdated-desc {
            color: #fca5a5;
            font-size: 0.8rem;
            line-height: 1.4;
        }
        .restlet-outdated-desc code {
            background: rgba(15, 23, 42, 0.65);
            color: #fde68a;
            padding: 1px 5px;
            border-radius: 4px;
        }
        .restlet-outdated-actions {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;
            flex-shrink: 0;
        }
        .reset-link {
            background: none;
            border: none;
            color: var(--text-secondary);
            font-size: 0.74rem;
            cursor: pointer;
            text-decoration: underline;
            padding: 0;
        }
        .reset-link:hover {
            color: var(--text-primary);
        }
        .sub-tabs {
            display: flex;
            gap: 8px;
            margin-bottom: 18px;
            flex-wrap: wrap;
        }
        .sub-tab-btn {
            padding: 7px 14px;
            border-radius: 6px;
            border: 1px solid var(--border-color);
            background: var(--bg-secondary);
            color: var(--text-secondary);
            font-size: 0.84rem;
            font-weight: 500;
            cursor: pointer;
        }
        .sub-tab-btn.active {
            background: rgba(59, 130, 246, 0.16);
            border-color: var(--accent);
            color: var(--text-primary);
        }
        @media (max-width: 820px) {
            .env-layout {
                grid-template-columns: 1fr;
            }
        }
    </style>
</head>
<body>
    <header>
        <div class="brand">
            <h1>NetSuite MCP Configuration</h1>
            <div class="config-path" id="configDirDisplay">Loading configuration path...</div>
        </div>
        <div class="header-actions">
            <span class="conn-pill" id="connPill" title="Local settings server connection status">
                <span class="conn-dot"></span>
                <span id="connPillText">Connected</span>
            </span>
            <span class="unsaved-pill" id="unsavedPill">Unsaved changes</span>
            <button class="btn" id="discardBtn" style="display:none;" onclick="discardChanges()">Discard Changes</button>
            <button class="btn btn-primary" id="saveBtn" onclick="saveAllSettings()">Save Changes</button>
        </div>
    </header>

    <div class="tabs-bar">
        <button class="tab-btn active" data-tab="environments" onclick="switchMainTab('environments')">Environments &amp; Tool Profiles</button>
        <button class="tab-btn" data-tab="global" onclick="switchMainTab('global')">Global &amp; SDF Defaults</button>
        <button class="tab-btn" data-tab="resources" onclick="switchMainTab('resources')">Resources</button>
    </div>

    <div id="statusBanner" class="banner">
        <span id="statusBannerText"></span>
        <button class="btn btn-sm" onclick="hideBanner()">Dismiss</button>
    </div>

    <main>
        <!-- TAB 1: ENVIRONMENTS -->
        <section id="tab-environments" class="tab-panel active">
            <div class="env-layout">
                <aside class="env-sidebar">
                    <div class="env-sidebar-header">
                        <h2>Environments</h2>
                        <button class="btn btn-sm btn-primary" onclick="addNewEnvironment()">+ Add</button>
                    </div>
                    <ul class="env-list" id="envList"></ul>
                </aside>
                <div id="envEditorArea"></div>
            </div>
        </section>

        <!-- TAB 2: GLOBAL CONFIG -->
        <section id="tab-global" class="tab-panel">
            <div class="sub-tabs" id="globalSubTabs"></div>
            <div id="globalSectionsContainer"></div>
        </section>

        <!-- TAB 3: RESOURCES -->
        <section id="tab-resources" class="tab-panel">
            <div class="card">
                <div class="card-header">
                    <div>
                        <h3>Companion NetSuite Files</h3>
                        <p>Download the version-matched NetSuite scripts bundled with this MCP server to upload into your NetSuite environment during initial setup or after a package upgrade.</p>
                    </div>
                </div>
                <div class="db-grid">
                    <div class="db-box">
                        <div>
                            <div class="db-box-header">
                                <span class="db-box-title">MCP Services RESTlet</span>
                                <code>rl_mcp_services.js</code>
                            </div>
                            <div class="db-meta" style="margin-top: 10px;">
                                <div>SuiteScript 2.1 RESTlet required for live SuiteQL queries, record operations, Saved Searches, SuiteAnalytics Datasets, script execution/logs, File Cabinet viewing, translations, and PDF/Email template rendering.</div>
                                <div style="margin-top: 8px;"><strong>Setup:</strong> Upload to <em>Documents &gt; Files &gt; SuiteScripts</em>, create a Script Record and Released Deployment, and enter its <code>scriptId</code> and <code>deploymentId</code> on your Environment tab.</div>
                            </div>
                        </div>
                        <div class="db-actions">
                            <button type="button" class="btn btn-primary btn-sm" onclick="downloadCompanionFile('rl_mcp_services.js')">
                                Download rl_mcp_services.js
                            </button>
                        </div>
                    </div>

                    <div class="db-box">
                        <div>
                            <div class="db-box-header">
                                <span class="db-box-title">NetSuite Schema Loader</span>
                                <code>MCPSchemaLoad.html</code>
                            </div>
                            <div class="db-meta" style="margin-top: 10px;">
                                <div>Browser-based utility that runs inside your active NetSuite session to extract native tables, custom record types, custom fields, and join relationships into a local SQLite database (<code>.db</code>).</div>
                                <div style="margin-top: 8px;"><strong>Setup:</strong> Upload to the NetSuite File Cabinet, click its Preview URL to open the utility, run an extraction, and load the downloaded <code>.db</code> file under <em>Schema &amp; Vector Database</em> on your Environment tab.</div>
                            </div>
                        </div>
                        <div class="db-actions">
                            <button type="button" class="btn btn-primary btn-sm" onclick="downloadCompanionFile('MCPSchemaLoad.html')">
                                Download MCPSchemaLoad.html
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    </main>

    <!-- Hidden file input for SQLite database picker -->
    <input type="file" id="sqliteFileInput" accept=".db,.sqlite,.sqlite3,application/x-sqlite3,application/octet-stream" style="display:none;" onchange="handleSqliteFilePicked(this)" />
    <!-- Hidden file input for M2M Private Key (.pem) picker -->
    <input type="file" id="m2mPrivateKeyInput" accept=".pem,.key,application/x-pem-file,text/plain" style="display:none;" onchange="handleM2MKeyFilePicked(this)" />

    <script>
        const SESSION_TOKEN = ${JSON.stringify(token)};
        const DEFAULT_PROFILE_NAME = "default";
        let appState = {
            configDir: "",
            activeEnvironment: null,
            activeProfile: "default",
            lastProfileByEnvironment: {},
            environments: {},
            oauth2StatusByEnv: {},
            defaultOAuth2RedirectUri: "http://127.0.0.1:45821/oauth2/callback",
            appConfig: {},
            schema: {
                environmentCredentialFields: [],
                globalSections: [],
                toolCategories: [],
                profilePresets: [],
                defaultEnabledCategories: ["table_discovery", "data_operations"],
                defaultDisabledTools: [
                    "netsuite_rebuild_vector_database"
                ],
                tools: []
            }
        };
        let selectedEnvName = null;
        let selectedProfileByEnv = {}; // { [envName]: profileName }
        let selectedEnvSubTabByEnv = {}; // { [envName]: "tools" | "schema" | "connection" }
        let openCategoryDetails = new Set(); // tracks which category details are expanded
        let selectedGlobalSectionId = null;
        let isDirty = false;
        let savedSnapshot = null;
        let lastConfigVersion = null;
        let pendingRenames = []; // [{ from, to }]
        let envDbStatusCache = {}; // { [envName]: statusObj }
        let envRestletVersionCache = {}; // { [envName]: { checking, checked, upToDate, outdated, deployedVersion, expectedVersion, reason, error } }
        let updatingCustomRecordsByEnv = {}; // { [envName]: boolean }
        let dbPollTimer = null;

        function takeSavedSnapshot() {
            savedSnapshot = JSON.parse(JSON.stringify({
                activeEnvironment: appState.activeEnvironment,
                activeProfile: appState.activeProfile || DEFAULT_PROFILE_NAME,
                lastProfileByEnvironment: appState.lastProfileByEnvironment || {},
                environments: appState.environments || {},
                appConfig: appState.appConfig || {}
            }));
        }

        function markDirty(dirty = true) {
            isDirty = dirty;
            const pill = document.getElementById("unsavedPill");
            const discardBtn = document.getElementById("discardBtn");
            if (dirty) {
                pill.classList.add("visible");
                if (discardBtn) discardBtn.style.display = "inline-flex";
            } else {
                pill.classList.remove("visible");
                if (discardBtn) discardBtn.style.display = "none";
            }
        }

        async function discardChanges() {
            pendingRenames = [];
            hideBanner();
            if (!savedSnapshot) {
                await loadSettings(true);
                return;
            }
            const restored = JSON.parse(JSON.stringify(savedSnapshot));
            appState.activeEnvironment = restored.activeEnvironment;
            appState.activeProfile = restored.activeProfile || DEFAULT_PROFILE_NAME;
            appState.lastProfileByEnvironment = restored.lastProfileByEnvironment || {};
            appState.environments = restored.environments || {};
            appState.appConfig = restored.appConfig || {};

            Object.keys(appState.environments).forEach(envName => {
                ensureEnvironmentProfiles(appState.environments[envName]);
            });

            const envNames = Object.keys(appState.environments);
            if (!selectedEnvName || !appState.environments[selectedEnvName]) {
                if (appState.activeEnvironment && appState.environments[appState.activeEnvironment]) {
                    selectedEnvName = appState.activeEnvironment;
                } else if (envNames.length > 0) {
                    selectedEnvName = envNames[0];
                } else {
                    selectedEnvName = null;
                }
            }

            Object.keys(selectedProfileByEnv).forEach(envName => {
                const env = appState.environments[envName];
                if (!env) {
                    delete selectedProfileByEnv[envName];
                } else if (!env.profiles || !env.profiles[selectedProfileByEnv[envName]]) {
                    const remembered = appState.lastProfileByEnvironment && appState.lastProfileByEnvironment[envName];
                    selectedProfileByEnv[envName] = (remembered && env.profiles && env.profiles[remembered])
                        ? remembered
                        : DEFAULT_PROFILE_NAME;
                }
            });

            renderAll();
            markDirty(false);
            if (selectedEnvName) {
                void refreshDbStatus(selectedEnvName);
                void ensureRestletVersionChecked(selectedEnvName);
            }
        }

        function showBanner(message, type = "success") {
            const banner = document.getElementById("statusBanner");
            const text = document.getElementById("statusBannerText");
            banner.className = "banner visible " + type;
            text.innerHTML = message;
        }

        function hideBanner() {
            const banner = document.getElementById("statusBanner");
            banner.className = "banner";
        }

        function showInlineResult(elementId, message, type = "ok", dismissible = true) {
            const el = document.getElementById(elementId);
            if (!el) return;
            el.className = "test-result visible " + type;
            if (dismissible) {
                el.innerHTML = \`
                    <span>\${escapeHtml(message)}</span>
                    <button type="button" class="test-result-dismiss" onclick="hideInlineResult('\${escapeHtml(elementId)}')" title="Dismiss">✕</button>
                \`;
            } else {
                el.innerHTML = \`<span>\${escapeHtml(message)}</span>\`;
            }
        }

        function hideInlineResult(elementId) {
            const el = document.getElementById(elementId);
            if (!el) return;
            el.className = "test-result";
            el.innerHTML = "";
        }

        function switchMainTab(tabName) {
            document.querySelectorAll(".tab-btn").forEach(btn => {
                btn.classList.toggle("active", btn.dataset.tab === tabName);
            });
            document.querySelectorAll(".tab-panel").forEach(panel => {
                panel.classList.toggle("active", panel.id === "tab-" + tabName);
            });
        }

        function createDefaultProfileObj() {
            const defCats = Array.isArray(appState.schema?.defaultEnabledCategories)
                ? [...appState.schema.defaultEnabledCategories]
                : ["table_discovery", "data_operations"];
            const defDisabled = Array.isArray(appState.schema?.defaultDisabledTools)
                ? [...appState.schema.defaultDisabledTools]
                : ["netsuite_rebuild_vector_database"];
            return {
                description: "",
                disableDestructive: false,
                disableSdf: false,
                allowDynamicActivation: true,
                enabledCategories: defCats,
                blockedCategories: [],
                enabledTools: [],
                disabledTools: defDisabled,
                blockedTools: [],
                allowedTools: []
            };
        }

        function ensureEnvironmentProfiles(env) {
            if (!env || typeof env !== "object") return;
            if (!env.profiles || typeof env.profiles !== "object" || Array.isArray(env.profiles)) {
                env.profiles = {};
            }
            if (!env.profiles[DEFAULT_PROFILE_NAME]) {
                env.profiles[DEFAULT_PROFILE_NAME] = createDefaultProfileObj();
            }
            Object.keys(env.profiles).forEach(pName => {
                const p = env.profiles[pName] || {};
                p.disableDestructive = Boolean(p.disableDestructive ?? false);
                p.disableSdf = Boolean(p.disableSdf ?? false);
                p.allowDynamicActivation = p.allowDynamicActivation !== undefined ? Boolean(p.allowDynamicActivation) : true;
                if (!Array.isArray(p.enabledCategories)) {
                    p.enabledCategories = Array.isArray(appState.schema?.defaultEnabledCategories)
                        ? [...appState.schema.defaultEnabledCategories]
                        : ["table_discovery", "data_operations"];
                }
                if (!Array.isArray(p.blockedCategories)) p.blockedCategories = [];
                if (!Array.isArray(p.enabledTools)) p.enabledTools = [];
                if (!Array.isArray(p.disabledTools)) {
                    p.disabledTools = Array.isArray(appState.schema?.defaultDisabledTools)
                        ? [...appState.schema.defaultDisabledTools]
                        : ["netsuite_rebuild_vector_database"];
                }
                if (!Array.isArray(p.blockedTools)) p.blockedTools = [];
                if (!Array.isArray(p.allowedTools)) p.allowedTools = [];
                env.profiles[pName] = p;
            });
        }

        function getRememberedOrDefaultProfileName(envName) {
            if (!envName || !appState.environments[envName]) return DEFAULT_PROFILE_NAME;
            const env = appState.environments[envName];
            ensureEnvironmentProfiles(env);
            if (envName === appState.activeEnvironment && appState.activeProfile && env.profiles[appState.activeProfile]) {
                return appState.activeProfile;
            }
            const remembered = appState.lastProfileByEnvironment && appState.lastProfileByEnvironment[envName];
            if (remembered && env.profiles[remembered]) {
                return remembered;
            }
            return DEFAULT_PROFILE_NAME;
        }

        function getSelectedProfileName(envName) {
            if (!envName || !appState.environments[envName]) return DEFAULT_PROFILE_NAME;
            const env = appState.environments[envName];
            ensureEnvironmentProfiles(env);
            const currentSel = selectedProfileByEnv[envName];
            if (currentSel && env.profiles[currentSel]) {
                return currentSel;
            }
            const fallback = getRememberedOrDefaultProfileName(envName);
            selectedProfileByEnv[envName] = fallback;
            return fallback;
        }

        function getSelectedEnvSubTab(envName, env) {
            if (envName && selectedEnvSubTabByEnv[envName]) {
                return selectedEnvSubTabByEnv[envName];
            }
            if (envName && env && !isEnvironmentAuthAndConfigReady(envName, env)) {
                return "connection";
            }
            return "tools";
        }

        function switchEnvSubTab(tabId) {
            if (!selectedEnvName) return;
            selectedEnvSubTabByEnv[selectedEnvName] = tabId;
            renderEnvEditor();
        }

        async function loadSettings(preserveSelection = false) {
            try {
                const res = await fetch("/api/settings?token=" + encodeURIComponent(SESSION_TOKEN));
                if (!res.ok) {
                    throw new Error("HTTP " + res.status);
                }
                const data = await res.json();
                const prevSelectedEnv = selectedEnvName;

                appState = data;
                if (!appState.oauth2StatusByEnv) {
                    appState.oauth2StatusByEnv = {};
                }
                if (!appState.defaultOAuth2RedirectUri) {
                    appState.defaultOAuth2RedirectUri = "http://127.0.0.1:45821/oauth2/callback";
                }
                if (!appState.activeProfile) {
                    appState.activeProfile = DEFAULT_PROFILE_NAME;
                }
                if (!appState.lastProfileByEnvironment || typeof appState.lastProfileByEnvironment !== "object") {
                    appState.lastProfileByEnvironment = {};
                }
                if (appState.activeEnvironment) {
                    appState.lastProfileByEnvironment[appState.activeEnvironment] = appState.activeProfile;
                }
                if (data.configVersion) {
                    lastConfigVersion = data.configVersion;
                }
                document.getElementById("configDirDisplay").textContent = "Config folder: " + data.configDir;

                Object.keys(appState.environments).forEach(envName => {
                    ensureEnvironmentProfiles(appState.environments[envName]);
                    if (!preserveSelection || !selectedProfileByEnv[envName]) {
                        selectedProfileByEnv[envName] = getRememberedOrDefaultProfileName(envName);
                    }
                });

                const envNames = Object.keys(appState.environments);
                if (preserveSelection && prevSelectedEnv && appState.environments[prevSelectedEnv]) {
                    selectedEnvName = prevSelectedEnv;
                } else if (appState.activeEnvironment && appState.environments[appState.activeEnvironment]) {
                    selectedEnvName = appState.activeEnvironment;
                } else if (envNames.length > 0) {
                    selectedEnvName = envNames[0];
                } else {
                    selectedEnvName = null;
                }

                if (appState.schema.globalSections.length > 0 && !selectedGlobalSectionId) {
                    selectedGlobalSectionId = appState.schema.globalSections[0].id;
                }

                takeSavedSnapshot();
                pendingRenames = [];
                renderAll();
                markDirty(false);
                if (selectedEnvName) {
                    void refreshDbStatus(selectedEnvName);
                    void ensureRestletVersionChecked(selectedEnvName);
                }
            } catch (err) {
                showBanner("Failed to load settings: " + err.message, "error");
            }
        }

        function renderAll() {
            renderEnvSidebar();
            renderEnvEditor();
            renderGlobalTab();
        }

        function renderEnvSidebar() {
            const listEl = document.getElementById("envList");
            listEl.innerHTML = "";
            const envNames = Object.keys(appState.environments);

            if (envNames.length === 0) {
                const emptyLi = document.createElement("li");
                emptyLi.style.padding = "12px";
                emptyLi.style.color = "var(--text-secondary)";
                emptyLi.style.fontSize = "0.83rem";
                emptyLi.textContent = "No environments configured yet.";
                listEl.appendChild(emptyLi);
                return;
            }

            envNames.forEach(name => {
                const li = document.createElement("li");
                li.className = "env-item" + (name === selectedEnvName ? " selected" : "");
                li.onclick = () => {
                    selectedEnvName = name;
                    renderEnvSidebar();
                    renderEnvEditor();
                    void refreshDbStatus(name);
                    void ensureRestletVersionChecked(name);
                };

                const nameSpan = document.createElement("span");
                nameSpan.className = "env-item-name";
                nameSpan.textContent = name;
                li.appendChild(nameSpan);

                if (name === appState.activeEnvironment) {
                    const badge = document.createElement("span");
                    badge.className = "badge badge-active";
                    badge.textContent = "Active (" + (appState.activeProfile || "default") + ")";
                    li.appendChild(badge);
                } else {
                    const rememberedProf = getRememberedOrDefaultProfileName(name);
                    const badge = document.createElement("span");
                    badge.className = "badge badge-muted";
                    badge.title = "Last active profile for " + name + ": '" + rememberedProf + "'";
                    badge.textContent = rememberedProf;
                    li.appendChild(badge);
                }

                listEl.appendChild(li);
            });
        }

        function addNewEnvironment() {
            let suggested = !appState.environments["SB"]
                ? "SB"
                : (!appState.environments["Prod"] ? "Prod" : "NewEnv");
            let counter = 1;
            while (appState.environments[suggested]) {
                counter++;
                suggested = "NewEnv" + counter;
            }

            const rawName = prompt(
                "Enter a name for the new NetSuite environment (e.g., 'SB', 'Prod'):",
                suggested
            );
            if (rawName === null) {
                return;
            }
            const candidate = rawName.trim();
            if (!candidate) {
                alert("Environment name cannot be empty.");
                return;
            }
            if (candidate.includes("/") || candidate.includes("\\\\") || candidate === "." || candidate === "..") {
                alert("Environment name cannot contain slashes or relative path dots.");
                return;
            }
            if (appState.environments[candidate]) {
                alert("An environment named '" + candidate + "' already exists.");
                return;
            }

            appState.environments[candidate] = {
                authType: "tba",
                accountId: "",
                sdfId: "",
                scriptId: "",
                deploymentId: "",
                consumerKey: "",
                consumerSecret: "",
                token: "",
                tokenSecret: "",
                browserClientId: "",
                m2mClientId: "",
                clientSecret: "",
                redirectUri: appState.defaultOAuth2RedirectUri || "http://127.0.0.1:45821/oauth2/callback",
                certificateId: "",
                privateKeyPath: "",
                profiles: {
                    [DEFAULT_PROFILE_NAME]: createDefaultProfileObj()
                }
            };

            if (Object.keys(appState.environments).length === 1 || !appState.activeEnvironment) {
                appState.activeEnvironment = candidate;
                appState.activeProfile = DEFAULT_PROFILE_NAME;
            }
            if (!appState.lastProfileByEnvironment) {
                appState.lastProfileByEnvironment = {};
            }
            appState.lastProfileByEnvironment[candidate] = DEFAULT_PROFILE_NAME;

            selectedEnvName = candidate;
            selectedProfileByEnv[candidate] = DEFAULT_PROFILE_NAME;
            selectedEnvSubTabByEnv[candidate] = "connection";
            markDirty(true);
            renderEnvSidebar();
            renderEnvEditor();
            void refreshDbStatus(candidate);
        }

        function deleteEnvironment(envName) {
            const isCurrent = envName === appState.activeEnvironment;
            const warningMsg = isCurrent
                ? "Are you sure you want to delete '" + envName + "'? This is currently the ACTIVE environment. Deleting it will leave no active environment selected unless another is chosen."
                : "Are you sure you want to delete environment '" + envName + "'?";

            if (!confirm(warningMsg)) {
                return;
            }

            delete appState.environments[envName];
            delete selectedProfileByEnv[envName];
            delete selectedEnvSubTabByEnv[envName];
            delete envRestletVersionCache[envName];
            if (appState.lastProfileByEnvironment) {
                delete appState.lastProfileByEnvironment[envName];
            }
            const remaining = Object.keys(appState.environments);

            if (isCurrent) {
                appState.activeEnvironment = null;
                appState.activeProfile = DEFAULT_PROFILE_NAME;
            }

            selectedEnvName = remaining.length > 0 ? remaining[0] : null;
            markDirty(true);
            renderEnvSidebar();
            renderEnvEditor();
            if (selectedEnvName) {
                void refreshDbStatus(selectedEnvName);
                void ensureRestletVersionChecked(selectedEnvName);
            }
        }

        async function promptRenameEnvironment(envName) {
            const oldName = envName || selectedEnvName;
            if (!oldName || !appState.environments[oldName]) {
                return;
            }

            const cachedDbSt = envDbStatusCache[oldName];
            if (cachedDbSt && cachedDbSt.rebuildState && cachedDbSt.rebuildState.status === "in_progress") {
                alert("Cannot rename '" + oldName + "' while a vector database rebuild is in progress.");
                return;
            }

            const rawName = prompt(
                "Enter a new name for environment '" + oldName + "':\\n\\n" +
                "(Linked schema database '" + oldName + ".db', vector index '" + oldName + ".lance', OAuth 2.0 tokens, and M2M key files will be renamed automatically.)",
                oldName
            );
            if (rawName === null) {
                return;
            }

            const newName = rawName.trim();
            if (!newName || newName === oldName) {
                return;
            }
            if (newName.includes("/") || newName.includes("\\\\") || newName === "." || newName === "..") {
                alert("Environment name cannot contain slashes or relative path dots.");
                return;
            }
            if (appState.environments[newName]) {
                alert("An environment named '" + newName + "' already exists.");
                return;
            }

            try {
                const res = await fetch("/api/rename-environment?token=" + encodeURIComponent(SESSION_TOKEN), {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ from: oldName, to: newName })
                });
                const data = await res.json();
                if (!res.ok || !data.success) {
                    throw new Error(data.error || ("HTTP " + res.status));
                }

                if (data.configVersion) {
                    lastConfigVersion = data.configVersion;
                }

                const updatedEnvs = {};
                Object.keys(appState.environments).forEach(k => {
                    if (k === oldName) {
                        updatedEnvs[newName] = appState.environments[k];
                    } else {
                        updatedEnvs[k] = appState.environments[k];
                    }
                });
                appState.environments = updatedEnvs;

                if (data.privateKeyPath && appState.environments[newName]) {
                    appState.environments[newName].privateKeyPath = data.privateKeyPath;
                }

                if (savedSnapshot && savedSnapshot.environments) {
                    if (savedSnapshot.environments[oldName]) {
                        const updatedSnapEnvs = {};
                        Object.keys(savedSnapshot.environments).forEach(k => {
                            if (k === oldName) {
                                updatedSnapEnvs[newName] = savedSnapshot.environments[k];
                                if (data.privateKeyPath) {
                                    updatedSnapEnvs[newName].privateKeyPath = data.privateKeyPath;
                                }
                            } else {
                                updatedSnapEnvs[k] = savedSnapshot.environments[k];
                            }
                        });
                        savedSnapshot.environments = updatedSnapEnvs;
                    }
                    if (savedSnapshot.activeEnvironment === oldName) {
                        savedSnapshot.activeEnvironment = newName;
                    }
                    if (savedSnapshot.lastProfileByEnvironment && savedSnapshot.lastProfileByEnvironment[oldName]) {
                        savedSnapshot.lastProfileByEnvironment[newName] = savedSnapshot.lastProfileByEnvironment[oldName];
                        delete savedSnapshot.lastProfileByEnvironment[oldName];
                    }
                }

                if (data.lastProfileByEnvironment) {
                    appState.lastProfileByEnvironment = data.lastProfileByEnvironment;
                } else if (appState.lastProfileByEnvironment && appState.lastProfileByEnvironment[oldName]) {
                    appState.lastProfileByEnvironment[newName] = appState.lastProfileByEnvironment[oldName];
                    delete appState.lastProfileByEnvironment[oldName];
                }

                if (selectedProfileByEnv[oldName]) {
                    selectedProfileByEnv[newName] = selectedProfileByEnv[oldName];
                    delete selectedProfileByEnv[oldName];
                }
                if (selectedEnvSubTabByEnv[oldName] !== undefined) {
                    selectedEnvSubTabByEnv[newName] = selectedEnvSubTabByEnv[oldName];
                    delete selectedEnvSubTabByEnv[oldName];
                }

                delete envDbStatusCache[oldName];
                if (data.dbStatus) {
                    envDbStatusCache[newName] = data.dbStatus;
                }
                if (envRestletVersionCache[oldName] !== undefined) {
                    envRestletVersionCache[newName] = envRestletVersionCache[oldName];
                    delete envRestletVersionCache[oldName];
                }

                if (!appState.oauth2StatusByEnv) {
                    appState.oauth2StatusByEnv = {};
                }
                delete appState.oauth2StatusByEnv[oldName];
                if (data.oauth2Status) {
                    appState.oauth2StatusByEnv[newName] = data.oauth2Status;
                }

                if (appState.activeEnvironment === oldName) {
                    appState.activeEnvironment = newName;
                }
                selectedEnvName = newName;

                renderEnvSidebar();
                renderEnvEditor();
                if (!data.dbStatus) {
                    void refreshDbStatus(newName);
                }

                showBanner(
                    "<strong>Renamed environment '" + escapeHtml(oldName) + "' to '" + escapeHtml(newName) + "'.</strong> " +
                    "All linked schema databases, vector indexes, OAuth 2.0 tokens, and key files have been migrated.",
                    "success"
                );
            } catch (err) {
                showBanner("Failed to rename environment: " + escapeHtml(err.message), "error");
            }
        }

        async function setAsActiveEnvironmentAndProfile(envName, profileName) {
            const targetProf = profileName || getRememberedOrDefaultProfileName(envName) || getSelectedProfileName(envName) || DEFAULT_PROFILE_NAME;
            appState.activeEnvironment = envName;
            appState.activeProfile = targetProf;
            if (!appState.lastProfileByEnvironment) {
                appState.lastProfileByEnvironment = {};
            }
            appState.lastProfileByEnvironment[envName] = targetProf;
            selectedProfileByEnv[envName] = targetProf;
            renderEnvSidebar();
            renderEnvEditor();

            try {
                const res = await fetch("/api/active-environment?token=" + encodeURIComponent(SESSION_TOKEN), {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ activeEnvironment: envName, activeProfile: targetProf })
                });
                const data = await res.json();
                if (res.ok && data.success) {
                    if (data.configVersion) {
                        lastConfigVersion = data.configVersion;
                    }
                    if (data.lastProfileByEnvironment) {
                        appState.lastProfileByEnvironment = data.lastProfileByEnvironment;
                    }
                    if (savedSnapshot && savedSnapshot.environments && savedSnapshot.environments[envName]) {
                        savedSnapshot.activeEnvironment = envName;
                        savedSnapshot.activeProfile = targetProf;
                        if (!savedSnapshot.lastProfileByEnvironment) {
                            savedSnapshot.lastProfileByEnvironment = {};
                        }
                        savedSnapshot.lastProfileByEnvironment[envName] = targetProf;
                    }
                    showBanner(
                        "<strong>Active environment set to '" + escapeHtml(envName) + "' (profile: '" + escapeHtml(targetProf) + "')!</strong> " +
                        "state.json has been updated and your MCP client has been notified to refresh its tool list.",
                        "success"
                    );
                } else {
                    markDirty(true);
                }
            } catch {
                markDirty(true);
            }
        }

        function handleHeaderInactiveProfilePreviewChange(envName, profileName) {
            if (!envName || !profileName) return;
            selectedProfileByEnv[envName] = profileName;
            if (!appState.lastProfileByEnvironment) {
                appState.lastProfileByEnvironment = {};
            }
            appState.lastProfileByEnvironment[envName] = profileName;
            renderEnvSidebar();
            renderEnvEditor();
        }

        function selectProfileTab(profileName) {
            if (!selectedEnvName) return;
            selectedProfileByEnv[selectedEnvName] = profileName;
            renderEnvEditor();
        }

        function addNewProfile() {
            if (!selectedEnvName || !appState.environments[selectedEnvName]) return;
            const env = appState.environments[selectedEnvName];
            ensureEnvironmentProfiles(env);

            const rawName = prompt("Enter a name for the new tool profile (e.g., 'developer', 'admin', 'readonly'):", "developer");
            if (!rawName) return;
            const profName = rawName.trim();
            if (!profName) return;

            if (env.profiles[profName]) {
                alert("A profile named '" + profName + "' already exists in environment '" + selectedEnvName + "'.");
                return;
            }

            // If user named it after a known preset, pre-populate from that preset
            const presets = appState.schema.profilePresets || [];
            const matchingPreset = presets.find(p => p.id.toLowerCase() === profName.toLowerCase());

            if (matchingPreset) {
                const defDisabled = Array.isArray(appState.schema?.defaultDisabledTools)
                    ? [...appState.schema.defaultDisabledTools]
                    : ["netsuite_rebuild_vector_database"];
                env.profiles[profName] = {
                    description: "",
                    disableDestructive: Boolean(matchingPreset.disableDestructive),
                    disableSdf: Boolean(matchingPreset.disableSdf),
                    allowDynamicActivation: Boolean(matchingPreset.allowDynamicActivation),
                    enabledCategories: [...matchingPreset.enabledCategories],
                    blockedCategories: Array.isArray(matchingPreset.blockedCategories) ? [...matchingPreset.blockedCategories] : [],
                    enabledTools: Array.isArray(matchingPreset.enabledTools) ? [...matchingPreset.enabledTools] : [],
                    disabledTools: Array.isArray(matchingPreset.disabledTools) ? [...matchingPreset.disabledTools] : defDisabled,
                    blockedTools: Array.isArray(matchingPreset.blockedTools) ? [...matchingPreset.blockedTools] : [],
                    allowedTools: Array.isArray(matchingPreset.allowedTools) ? [...matchingPreset.allowedTools] : []
                };
            } else {
                env.profiles[profName] = createDefaultProfileObj();
            }

            selectedProfileByEnv[selectedEnvName] = profName;
            markDirty(true);
            renderEnvEditor();
        }

        function deleteSelectedProfile() {
            if (!selectedEnvName || !appState.environments[selectedEnvName]) return;
            const env = appState.environments[selectedEnvName];
            const profName = getSelectedProfileName(selectedEnvName);

            if (profName === DEFAULT_PROFILE_NAME) {
                alert("The 'default' profile is permanent and cannot be deleted.");
                return;
            }

            if (!confirm("Delete profile '" + profName + "' from environment '" + selectedEnvName + "'?")) {
                return;
            }

            delete env.profiles[profName];
            selectedProfileByEnv[selectedEnvName] = DEFAULT_PROFILE_NAME;

            if (appState.lastProfileByEnvironment && appState.lastProfileByEnvironment[selectedEnvName] === profName) {
                appState.lastProfileByEnvironment[selectedEnvName] = DEFAULT_PROFILE_NAME;
            }
            if (appState.activeEnvironment === selectedEnvName && appState.activeProfile === profName) {
                appState.activeProfile = DEFAULT_PROFILE_NAME;
            }

            markDirty(true);
            renderEnvSidebar();
            renderEnvEditor();
        }

        function applyPresetToSelectedProfile(presetId) {
            if (!selectedEnvName || !appState.environments[selectedEnvName]) return;
            const env = appState.environments[selectedEnvName];
            const profName = getSelectedProfileName(selectedEnvName);
            const prof = env.profiles[profName];
            if (!prof) return;

            const presets = appState.schema.profilePresets || [];
            const preset = presets.find(p => p.id === presetId);
            if (!preset) return;

            const defDisabled = Array.isArray(appState.schema?.defaultDisabledTools)
                ? [...appState.schema.defaultDisabledTools]
                : ["netsuite_rebuild_vector_database"];

            prof.disableDestructive = Boolean(preset.disableDestructive);
            prof.disableSdf = Boolean(preset.disableSdf);
            prof.allowDynamicActivation = Boolean(preset.allowDynamicActivation);
            prof.enabledCategories = [...preset.enabledCategories];
            prof.blockedCategories = Array.isArray(preset.blockedCategories) ? [...preset.blockedCategories] : [];
            prof.enabledTools = Array.isArray(preset.enabledTools) ? [...preset.enabledTools] : [];
            prof.disabledTools = Array.isArray(preset.disabledTools) ? [...preset.disabledTools] : defDisabled;
            prof.blockedTools = Array.isArray(preset.blockedTools) ? [...preset.blockedTools] : [];
            prof.allowedTools = Array.isArray(preset.allowedTools) ? [...preset.allowedTools] : [];

            markDirty(true);
            renderEnvEditor();
        }

        function updateProfileDescription(val) {
            if (!selectedEnvName || !appState.environments[selectedEnvName]) return;
            const env = appState.environments[selectedEnvName];
            const profName = getSelectedProfileName(selectedEnvName);
            if (!env.profiles[profName]) return;
            env.profiles[profName].description = val;
            markDirty(true);
        }

        function updateProfileFlag(flagKey, checked) {
            if (!selectedEnvName || !appState.environments[selectedEnvName]) return;
            const env = appState.environments[selectedEnvName];
            const profName = getSelectedProfileName(selectedEnvName);
            const prof = env.profiles[profName];
            if (!prof) return;

            prof[flagKey] = Boolean(checked);
            markDirty(true);
            renderEnvEditor();
        }

        function toggleProfileCategory(categoryId, enabled) {
            if (!selectedEnvName || !appState.environments[selectedEnvName]) return;
            const env = appState.environments[selectedEnvName];
            const profName = getSelectedProfileName(selectedEnvName);
            const prof = env.profiles[profName];
            if (!prof) return;

            if (!Array.isArray(prof.enabledCategories)) prof.enabledCategories = [];
            if (!Array.isArray(prof.blockedCategories)) prof.blockedCategories = [];
            if (prof.blockedCategories.includes(categoryId)) return;

            const idx = prof.enabledCategories.indexOf(categoryId);

            if (enabled && idx === -1) {
                prof.enabledCategories.push(categoryId);
            } else if (!enabled && idx !== -1) {
                prof.enabledCategories.splice(idx, 1);
            }

            // Note: We intentionally preserve prof.disabledTools and prof.enabledTools so toggling
            // a category off and back on never loses per-tool overrides.
            markDirty(true);
            renderEnvEditor();
        }

        function toggleBlockCategory(categoryId, blocked) {
            if (!selectedEnvName || !appState.environments[selectedEnvName]) return;
            const env = appState.environments[selectedEnvName];
            const profName = getSelectedProfileName(selectedEnvName);
            const prof = env.profiles[profName];
            if (!prof) return;

            if (!Array.isArray(prof.blockedCategories)) prof.blockedCategories = [];
            if (!Array.isArray(prof.enabledCategories)) prof.enabledCategories = [];

            const bIdx = prof.blockedCategories.indexOf(categoryId);
            if (blocked) {
                if (bIdx === -1) prof.blockedCategories.push(categoryId);
                prof.enabledCategories = prof.enabledCategories.filter(c => c !== categoryId);
            } else {
                if (bIdx !== -1) prof.blockedCategories.splice(bIdx, 1);
            }

            markDirty(true);
            renderEnvEditor();
        }

        function toggleIndividualToolStartup(toolName, categoryId, enabled) {
            if (!selectedEnvName || !appState.environments[selectedEnvName]) return;
            const env = appState.environments[selectedEnvName];
            const profName = getSelectedProfileName(selectedEnvName);
            const prof = env.profiles[profName];
            if (!prof) return;

            if (!Array.isArray(prof.enabledCategories)) prof.enabledCategories = [];
            if (!Array.isArray(prof.enabledTools)) prof.enabledTools = [];
            if (!Array.isArray(prof.disabledTools)) prof.disabledTools = [];

            const isCatEnabled = prof.enabledCategories.includes(categoryId);

            if (isCatEnabled) {
                // Category is ON at startup: enabled tools are not in disabledTools; disabled tools are in disabledTools
                if (enabled) {
                    prof.disabledTools = prof.disabledTools.filter(t => t !== toolName);
                } else {
                    if (!prof.disabledTools.includes(toolName)) {
                        prof.disabledTools.push(toolName);
                    }
                    prof.enabledTools = prof.enabledTools.filter(t => t !== toolName);
                }
            } else {
                // Category is OFF at startup: enabled tools are in enabledTools; disabled tools are not in enabledTools
                if (enabled) {
                    if (!prof.enabledTools.includes(toolName)) {
                        prof.enabledTools.push(toolName);
                    }
                    prof.disabledTools = prof.disabledTools.filter(t => t !== toolName);
                } else {
                    prof.enabledTools = prof.enabledTools.filter(t => t !== toolName);
                }
            }

            markDirty(true);
            renderEnvEditor();
        }

        function toggleIndividualToolBlocked(toolName, blocked) {
            if (!selectedEnvName || !appState.environments[selectedEnvName]) return;
            const env = appState.environments[selectedEnvName];
            const profName = getSelectedProfileName(selectedEnvName);
            const prof = env.profiles[profName];
            if (!prof) return;

            if (!Array.isArray(prof.blockedTools)) prof.blockedTools = [];
            if (!Array.isArray(prof.enabledTools)) prof.enabledTools = [];
            if (!Array.isArray(prof.allowedTools)) prof.allowedTools = [];

            if (blocked) {
                if (!prof.blockedTools.includes(toolName)) {
                    prof.blockedTools.push(toolName);
                }
                prof.enabledTools = prof.enabledTools.filter(t => t !== toolName);
                prof.allowedTools = prof.allowedTools.filter(t => t !== toolName);
            } else {
                prof.blockedTools = prof.blockedTools.filter(t => t !== toolName);
            }

            markDirty(true);
            renderEnvEditor();
        }

        function toggleIndividualToolGuardrailException(toolName, allowed) {
            if (!selectedEnvName || !appState.environments[selectedEnvName]) return;
            const env = appState.environments[selectedEnvName];
            const profName = getSelectedProfileName(selectedEnvName);
            const prof = env.profiles[profName];
            if (!prof) return;

            if (!Array.isArray(prof.allowedTools)) prof.allowedTools = [];
            if (!Array.isArray(prof.blockedTools)) prof.blockedTools = [];

            if (allowed) {
                if (!prof.allowedTools.includes(toolName)) {
                    prof.allowedTools.push(toolName);
                }
                prof.blockedTools = prof.blockedTools.filter(t => t !== toolName);
            } else {
                prof.allowedTools = prof.allowedTools.filter(t => t !== toolName);
            }

            markDirty(true);
            renderEnvEditor();
        }

        function clearGuardrailExceptions(guardrailType) {
            if (!selectedEnvName || !appState.environments[selectedEnvName]) return;
            const env = appState.environments[selectedEnvName];
            const profName = getSelectedProfileName(selectedEnvName);
            const prof = env.profiles[profName];
            if (!prof || !Array.isArray(prof.allowedTools)) return;

            const selectableTools = appState.schema.tools || [];
            const toolMap = {};
            selectableTools.forEach(t => { toolMap[t.name] = t; });

            prof.allowedTools = prof.allowedTools.filter(tName => {
                const t = toolMap[tName];
                if (!t) return false;
                if (guardrailType === "destructive") {
                    if (t.isDestructive && !(t.requiresSdf && prof.disableSdf === true)) {
                        return false;
                    }
                    if (t.isDestructive) return false;
                } else if (guardrailType === "sdf") {
                    if (t.requiresSdf) return false;
                }
                return true;
            });

            markDirty(true);
            renderEnvEditor();
        }

        function toggleCategoryDrawer(catId) {
            if (openCategoryDetails.has(catId)) {
                openCategoryDetails.delete(catId);
            } else {
                openCategoryDetails.add(catId);
            }
            const el = document.getElementById("tool_cat_section_" + catId);
            if (el) {
                el.classList.toggle("is-open", openCategoryDetails.has(catId));
            }
        }

        function escapeHtml(str) {
            return String(str ?? "")
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;");
        }

        function formatBytes(bytes) {
            if (!bytes || bytes <= 0) return "0 B";
            const units = ["B", "KB", "MB", "GB"];
            let idx = 0;
            let val = bytes;
            while (val >= 1024 && idx < units.length - 1) {
                val /= 1024;
                idx++;
            }
            return val.toFixed(idx === 0 ? 0 : 2) + " " + units[idx];
        }

        function formatTimestamp(ms) {
            if (!ms) return "";
            try {
                return new Date(ms).toLocaleString();
            } catch {
                return "";
            }
        }

        function formatPhaseLabel(phase) {
            switch (phase) {
                case "loading_schema": return "Loading schema tables and fields...";
                case "generating_embeddings": return "Generating table embeddings...";
                case "writing_database": return "Writing LanceDB vector database...";
                case "done": return "Completed";
                case "error": return "Failed";
                default: return phase || "";
            }
        }

        function getRestletVersionBannerHtml(envName) {
            if (!envName) return "";
            const st = envRestletVersionCache[envName];
            if (!st || !st.outdated) {
                return "";
            }
            const expectedVer = st.expectedVersion || appState.expectedRestletVersion || 1;
            const deployedLabel = st.deployedVersion !== null && st.deployedVersion !== undefined
                ? "v" + st.deployedVersion
                : "pre-versioned (older)";
            const isChecking = Boolean(st.checking);

            return \`
                <div class="restlet-outdated-banner">
                    <div class="restlet-outdated-info">
                        <div class="restlet-outdated-title">
                            <span>⚠️ Deployed MCP RESTlet is Out of Date</span>
                        </div>
                        <div class="restlet-outdated-desc">
                            The <code>rl_mcp_services.js</code> RESTlet deployed in <strong>\${escapeHtml(envName)}</strong> is <strong>\${escapeHtml(deployedLabel)}</strong>, while this project uses <strong>v\${escapeHtml(expectedVer)}</strong>. Download the latest <code>rl_mcp_services.js</code>, upload it to your NetSuite File Cabinet, and click <strong>Check Again</strong>.
                        </div>
                    </div>
                    <div class="restlet-outdated-actions">
                        <button
                            type="button"
                            class="btn btn-sm"
                            onclick="downloadCompanionFile('rl_mcp_services.js')"
                            title="Download the latest bundled rl_mcp_services.js to upload to NetSuite"
                        >
                            <svg class="btn-icon-svg" viewBox="0 0 24 24">
                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                                <polyline points="7 10 12 15 17 10"></polyline>
                                <line x1="12" y1="15" x2="12" y2="3"></line>
                            </svg>
                            <span>Download rl_mcp_services.js</span>
                        </button>
                        <button
                            type="button"
                            class="btn btn-sm btn-primary"
                            \${isChecking ? "disabled" : ""}
                            onclick="checkEnvironmentRestletVersion('\${escapeHtml(envName)}', true)"
                            title="Re-check the deployed RESTlet version in NetSuite"
                        >
                            <svg class="btn-icon-svg \${isChecking ? 'spin-svg' : ''}" viewBox="0 0 24 24">
                                <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path>
                                <path d="M3 3v5h5"></path>
                                <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"></path>
                                <path d="M16 16h5v5"></path>
                            </svg>
                            <span>\${isChecking ? "Checking..." : "Check Again"}</span>
                        </button>
                    </div>
                </div>
            \`;
        }

        function updateRestletVersionBanner() {
            const container = document.getElementById("restletVersionWarningContainer");
            if (!container || !selectedEnvName) return;
            container.innerHTML = getRestletVersionBannerHtml(selectedEnvName);
        }

        async function checkEnvironmentRestletVersion(envName, isManualCheck = false) {
            if (!envName || !appState.environments[envName]) return;
            const env = appState.environments[envName];
            if (!isEnvironmentAuthAndConfigReady(envName, env)) {
                return;
            }

            const existing = envRestletVersionCache[envName];
            if (existing && existing.checking) {
                return;
            }

            envRestletVersionCache[envName] = {
                ...(existing || {}),
                checking: true
            };
            if (selectedEnvName === envName) {
                updateRestletVersionBanner();
            }

            try {
                const res = await fetch("/api/check-restlet-version?token=" + encodeURIComponent(SESSION_TOKEN) + "&env=" + encodeURIComponent(envName), {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ environment: envName, config: env })
                });
                const data = await res.json();
                envRestletVersionCache[envName] = {
                    checking: false,
                    checked: Boolean(data.checked),
                    upToDate: Boolean(data.upToDate),
                    outdated: Boolean(data.outdated),
                    deployedVersion: data.deployedVersion ?? null,
                    expectedVersion: data.expectedVersion || appState.expectedRestletVersion || 1,
                    reason: data.reason,
                    error: data.error
                };

                if (selectedEnvName === envName) {
                    updateRestletVersionBanner();
                    if (isManualCheck && !data.checked && data.error) {
                        showInlineResult("testConnResult", "✗ Could not verify RESTlet version: " + data.error, "err", true);
                    }
                }
            } catch (err) {
                envRestletVersionCache[envName] = {
                    ...(existing || {}),
                    checking: false,
                    checked: false
                };
                if (selectedEnvName === envName) {
                    updateRestletVersionBanner();
                    if (isManualCheck) {
                        showInlineResult("testConnResult", "✗ Failed to check RESTlet version: " + err.message, "err", true);
                    }
                }
            }
        }

        function ensureRestletVersionChecked(envName) {
            if (!envName || !appState.environments[envName]) return;
            const cached = envRestletVersionCache[envName];
            if (cached && (cached.checked || cached.checking)) {
                return;
            }
            void checkEnvironmentRestletVersion(envName, false);
        }

        function getSchemaSubTabBadgeHtml(envName) {
            const st = envName ? envDbStatusCache[envName] : null;
            if (!st) {
                return '<span class="badge badge-muted">...</span>';
            }
            const rebuild = st.rebuildState;
            const isRebuilding = rebuild && rebuild.status === "in_progress";
            const isOutOfDate =
                st.sqliteExists &&
                st.lanceExists &&
                st.sqliteModifiedAt &&
                st.lanceModifiedAt &&
                st.sqliteModifiedAt > st.lanceModifiedAt + 2000;

            if (isRebuilding) {
                return '<span class="badge badge-override">Building...</span>';
            }
            if (!st.sqliteExists) {
                return '<span class="badge badge-warning">Missing DB</span>';
            }
            if (!st.lanceExists) {
                return '<span class="badge badge-warning">Vector Not Built</span>';
            }
            if (isOutOfDate) {
                return '<span class="badge badge-warning">Needs Rebuild</span>';
            }
            return '<span class="badge badge-active">✓ Ready</span>';
        }

        function updateSchemaSubTabBadge() {
            const badgeContainer = document.getElementById("envSubTabSchemaBadge");
            if (badgeContainer && selectedEnvName) {
                badgeContainer.innerHTML = getSchemaSubTabBadgeHtml(selectedEnvName);
            }
        }

        async function refreshDbStatus(envName) {
            if (!envName) return;
            try {
                const res = await fetch("/api/db-status?token=" + encodeURIComponent(SESSION_TOKEN) + "&env=" + encodeURIComponent(envName));
                if (!res.ok) return;
                const data = await res.json();
                if (data.success) {
                    envDbStatusCache[envName] = data;
                    if (selectedEnvName === envName) {
                        updateSchemaSubTabBadge();
                        renderDbStatusCardContent();
                    }
                    const isBuilding = data.rebuildState && data.rebuildState.status === "in_progress";
                    if (isBuilding && selectedEnvName === envName) {
                        clearTimeout(dbPollTimer);
                        dbPollTimer = setTimeout(() => {
                            void refreshDbStatus(envName);
                        }, 1200);
                    }
                }
            } catch {
                // ignore background status errors
            }
        }

        function renderDbStatusCardContent() {
            const container = document.getElementById("dbStatusCardBody");
            if (!container || !selectedEnvName) return;

            const st = envDbStatusCache[selectedEnvName];
            if (!st) {
                container.innerHTML = '<div class="help-text">Checking database status...</div>';
                return;
            }

            const rebuild = st.rebuildState;
            const isRebuilding = rebuild && rebuild.status === "in_progress";
            const isUpdatingCustomRecords = Boolean(updatingCustomRecordsByEnv[selectedEnvName]);
            const isOutOfDate = st.sqliteExists && st.lanceExists && st.sqliteModifiedAt && st.lanceModifiedAt && (st.sqliteModifiedAt > st.lanceModifiedAt + 2000);

            let sqliteBadge = st.sqliteExists
                ? '<span class="badge badge-active">Loaded</span>'
                : '<span class="badge badge-warning">Missing</span>';

            let sqliteMeta = "";
            if (st.sqliteExists) {
                let countStr = "";
                if (typeof st.sqliteTableCount === "number") {
                    if (typeof st.sqliteNativeTableCount === "number" && typeof st.sqliteCustomTableCount === "number") {
                        countStr = \`\${st.sqliteTableCount} tables (\${st.sqliteNativeTableCount} native, \${st.sqliteCustomTableCount} custom) • \`;
                    } else {
                        countStr = \`\${st.sqliteTableCount} tables • \`;
                    }
                }
                sqliteMeta = \`
                    <div><strong>File:</strong> <code>\${escapeHtml(selectedEnvName)}.db</code></div>
                    <div><strong>Details:</strong> \${countStr}\${formatBytes(st.sqliteSize)}</div>
                    <div><strong>Updated:</strong> \${escapeHtml(formatTimestamp(st.sqliteModifiedAt))}</div>
                \`;
            } else {
                sqliteMeta = \`
                    <div>No SQLite schema database found at <code>\${escapeHtml(selectedEnvName)}.db</code>.</div>
                    <div style="margin-top:4px;">Export a schema database using <code>MCPSchemaLoad.html</code> in NetSuite, then click below to load and rename it automatically.</div>
                \`;
            }

            let lanceBadge = "";
            if (isRebuilding) {
                lanceBadge = '<span class="badge badge-override">Building...</span>';
            } else if (st.lanceExists && isOutOfDate) {
                lanceBadge = '<span class="badge badge-warning">Needs Rebuild</span>';
            } else if (st.lanceExists) {
                lanceBadge = '<span class="badge badge-active">Ready</span>';
            } else {
                lanceBadge = '<span class="badge badge-warning">Not Built</span>';
            }

            let lanceMeta = "";
            if (isRebuilding) {
                const pct = rebuild.totalTables > 0
                    ? Math.round((rebuild.processedTables / rebuild.totalTables) * 100)
                    : 5;
                const elapsed = ((Date.now() - rebuild.startedAt) / 1000).toFixed(1);
                lanceMeta = \`
                    <div><strong>Phase:</strong> \${escapeHtml(formatPhaseLabel(rebuild.phase))}</div>
                    <div><strong>Progress:</strong> \${rebuild.totalTables > 0 ? \`\${rebuild.processedTables} / \${rebuild.totalTables} tables (\${pct}%)\` : "Preparing tables..."} • \${elapsed}s</div>
                    <div class="progress-wrap">
                        <div class="progress-track">
                            <div class="progress-fill" style="width: \${pct}%;"></div>
                        </div>
                    </div>
                \`;
            } else if (rebuild && rebuild.status === "failed") {
                lanceMeta = \`
                    <div style="color:#fca5a5;"><strong>Last rebuild failed:</strong> \${escapeHtml(rebuild.error || "Unknown error")}</div>
                \`;
            } else if (st.lanceExists) {
                const lastCompletedNote = (rebuild && rebuild.status === "completed")
                    ? \`<div><strong>Last build:</strong> Indexed \${rebuild.processedTables} tables in \${((rebuild.completedAt - rebuild.startedAt) / 1000).toFixed(1)}s</div>\`
                    : "";
                lanceMeta = \`
                    <div><strong>Directory:</strong> <code>\${escapeHtml(selectedEnvName)}.lance</code></div>
                    <div><strong>Updated:</strong> \${escapeHtml(formatTimestamp(st.lanceModifiedAt))}</div>
                    \${lastCompletedNote}
                    \${isOutOfDate ? '<div class="toggle-note">⚠️ SQLite database is newer than the vector database. Rebuild recommended.</div>' : ''}
                \`;
            } else {
                lanceMeta = \`
                    <div>Vector database <code>\${escapeHtml(selectedEnvName)}.lance</code> has not been built yet.</div>
                    <div style="margin-top:4px;">Required for natural-language semantic table search (<code>netsuite_search_tables</code>).</div>
                \`;
            }

            container.innerHTML = \`
                <div class="db-grid">
                    <div class="db-box">
                        <div>
                            <div class="db-box-header">
                                <span class="db-box-title">SQLite Schema Database</span>
                                \${sqliteBadge}
                            </div>
                            <div class="db-meta" style="margin-top: 10px;">
                                \${sqliteMeta}
                            </div>
                        </div>
                        <div class="db-actions">
                            \${st.sqliteExists ? \`
                            <button
                                class="btn btn-sm"
                                \${(isRebuilding || isUpdatingCustomRecords) ? 'disabled' : ''}
                                onclick="triggerUpdateCustomRecords()"
                                title="Queries NetSuite via SuiteQL to update all custom record types and custom fields (including custom fields on native tables) in place inside \${escapeHtml(selectedEnvName)}.db"
                            >
                                <svg class="btn-icon-svg \${isUpdatingCustomRecords ? 'spin-svg' : ''}" viewBox="0 0 24 24">
                                    <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path>
                                    <path d="M3 3v5h5"></path>
                                    <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"></path>
                                    <path d="M16 16h5v5"></path>
                                </svg>
                                <span>\${isUpdatingCustomRecords ? "Syncing Schema..." : "Sync Custom Schema"}</span>
                            </button>
                            <div class="db-actions-group">
                                <button
                                    class="btn btn-sm btn-ghost"
                                    \${(isRebuilding || isUpdatingCustomRecords) ? 'disabled' : ''}
                                    onclick="triggerSqliteFilePicker()"
                                    title="Upload and replace \${escapeHtml(selectedEnvName)}.db with a new SQLite database file"
                                >
                                    <svg class="btn-icon-svg" viewBox="0 0 24 24">
                                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                                        <polyline points="17 8 12 3 7 8"></polyline>
                                        <line x1="12" y1="3" x2="12" y2="15"></line>
                                    </svg>
                                    <span>Replace</span>
                                </button>
                                <button
                                    class="btn btn-sm btn-ghost"
                                    \${(isRebuilding || isUpdatingCustomRecords) ? 'disabled' : ''}
                                    onclick="downloadSqliteDatabase()"
                                    title="Download a local copy of \${escapeHtml(selectedEnvName)}.db"
                                >
                                    <svg class="btn-icon-svg" viewBox="0 0 24 24">
                                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                                        <polyline points="7 10 12 15 17 10"></polyline>
                                        <line x1="12" y1="15" x2="12" y2="3"></line>
                                    </svg>
                                    <span>Download</span>
                                </button>
                            </div>
                            \` : \`
                            <button
                                class="btn btn-sm btn-primary"
                                \${(isRebuilding || isUpdatingCustomRecords) ? 'disabled' : ''}
                                onclick="triggerSqliteFilePicker()"
                            >
                                <svg class="btn-icon-svg" viewBox="0 0 24 24">
                                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                                    <polyline points="17 8 12 3 7 8"></polyline>
                                    <line x1="12" y1="3" x2="12" y2="15"></line>
                                </svg>
                                <span>Load SQLite Database...</span>
                            </button>
                            \`}
                        </div>
                    </div>

                    <div class="db-box">
                        <div>
                            <div class="db-box-header">
                                <span class="db-box-title">LanceDB Vector Database</span>
                                \${lanceBadge}
                            </div>
                            <div class="db-meta" style="margin-top: 10px;">
                                \${lanceMeta}
                            </div>
                        </div>
                        <div class="db-actions">
                            <button
                                class="btn btn-sm \${(!st.lanceExists || isOutOfDate) && st.sqliteExists ? 'btn-primary' : ''}"
                                \${(!st.sqliteExists || isRebuilding || isUpdatingCustomRecords) ? 'disabled' : ''}
                                onclick="triggerVectorDbRebuild()"
                            >
                                \${isRebuilding ? "Rebuilding Vector Database..." : (st.lanceExists ? "Rebuild Vector Database" : "Build Vector Database")}
                            </button>
                        </div>
                    </div>
                </div>
                <div id="dbActionResult" class="test-result"></div>
            \`;
        }

        function triggerSqliteFilePicker() {
            const input = document.getElementById("sqliteFileInput");
            if (!input) return;
            input.value = "";
            input.click();
        }

        function downloadSqliteDatabase() {
            if (!selectedEnvName) return;
            const envName = selectedEnvName;
            const downloadUrl = "/api/download-sqlite?token=" + encodeURIComponent(SESSION_TOKEN) + "&env=" + encodeURIComponent(envName);
            const link = document.createElement("a");
            link.href = downloadUrl;
            link.download = envName + ".db";
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        }

        function downloadCompanionFile(fileName) {
            if (!fileName) return;
            const downloadUrl = "/api/download-companion-file?token=" + encodeURIComponent(SESSION_TOKEN) + "&file=" + encodeURIComponent(fileName);
            const link = document.createElement("a");
            link.href = downloadUrl;
            link.download = fileName;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        }

        async function handleSqliteFilePicked(inputEl) {
            const file = inputEl.files && inputEl.files[0];
            if (!file || !selectedEnvName) return;

            const envName = selectedEnvName;
            showInlineResult(
                "dbActionResult",
                "Uploading and validating '" + file.name + "' for environment '" + envName + "'...",
                "ok",
                false
            );

            try {
                const arrayBuffer = await file.arrayBuffer();
                const res = await fetch("/api/upload-sqlite?token=" + encodeURIComponent(SESSION_TOKEN) + "&env=" + encodeURIComponent(envName), {
                    method: "POST",
                    headers: { "Content-Type": "application/octet-stream" },
                    body: arrayBuffer
                });
                const data = await res.json();
                if (!res.ok || !data.success) {
                    throw new Error(data.error || ("HTTP " + res.status));
                }

                envDbStatusCache[envName] = data;
                updateSchemaSubTabBadge();
                renderDbStatusCardContent();

                showInlineResult(
                    "dbActionResult",
                    "✓ Loaded '" + file.name + "' as '" + envName + ".db' (" + data.tableCount + " tables, " + data.fieldCount + " fields).",
                    "ok",
                    true
                );
            } catch (err) {
                showInlineResult(
                    "dbActionResult",
                    "✗ Failed to load SQLite database: " + err.message,
                    "err",
                    true
                );
            }
        }

        async function triggerUpdateCustomRecords() {
            if (!selectedEnvName) return;
            const envName = selectedEnvName;
            const envCfg = appState.environments[envName];

            updatingCustomRecordsByEnv[envName] = true;
            renderDbStatusCardContent();

            showInlineResult(
                "dbActionResult",
                "Fetching custom record types and custom fields from NetSuite via SuiteQL and updating '" + envName + ".db' in place...",
                "ok",
                false
            );

            try {
                const res = await fetch("/api/update-custom-records?token=" + encodeURIComponent(SESSION_TOKEN) + "&env=" + encodeURIComponent(envName), {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ config: envCfg })
                });
                const data = await res.json();
                if (!res.ok || !data.success) {
                    throw new Error(data.error || ("HTTP " + res.status));
                }

                updatingCustomRecordsByEnv[envName] = false;
                envDbStatusCache[envName] = data;
                if (selectedEnvName === envName) {
                    updateSchemaSubTabBadge();
                    renderDbStatusCardContent();
                    showInlineResult(
                        "dbActionResult",
                        "✓ " + (data.message || ("Updated custom records and fields in '" + envName + ".db'.")),
                        "ok",
                        true
                    );
                }
            } catch (err) {
                updatingCustomRecordsByEnv[envName] = false;
                if (selectedEnvName === envName) {
                    renderDbStatusCardContent();
                    showInlineResult(
                        "dbActionResult",
                        "✗ Failed to update custom records: " + err.message,
                        "err",
                        true
                    );
                }
            }
        }

        async function triggerVectorDbRebuild() {
            if (!selectedEnvName) return;
            const envName = selectedEnvName;

            try {
                const res = await fetch("/api/rebuild-vector-db?token=" + encodeURIComponent(SESSION_TOKEN) + "&env=" + encodeURIComponent(envName), {
                    method: "POST"
                });
                const data = await res.json();
                if (!res.ok || !data.success) {
                    throw new Error(data.error || ("HTTP " + res.status));
                }
                await refreshDbStatus(envName);
            } catch (err) {
                showInlineResult(
                    "dbActionResult",
                    "✗ Failed to start vector database rebuild: " + err.message,
                    "err",
                    true
                );
            }
        }

        function isEnvironmentAuthAndConfigReady(envName, env) {
            if (!env || typeof env !== "object") return false;
            const hasBase =
                typeof env.accountId === "string" && env.accountId.trim() !== "" &&
                typeof env.scriptId === "string" && env.scriptId.trim() !== "" &&
                typeof env.deploymentId === "string" && env.deploymentId.trim() !== "";
            if (!hasBase) return false;

            const aType = (env.authType === "oauth2_m2m" || env.authType === "oauth2_auth_code")
                ? env.authType
                : "tba";
            const oauth2Status = (appState.oauth2StatusByEnv && appState.oauth2StatusByEnv[envName]) || null;

            if (aType === "tba") {
                return (
                    typeof env.consumerKey === "string" && env.consumerKey.trim() !== "" &&
                    typeof env.consumerSecret === "string" && env.consumerSecret.trim() !== "" &&
                    typeof env.token === "string" && env.token.trim() !== "" &&
                    typeof env.tokenSecret === "string" && env.tokenSecret.trim() !== ""
                );
            }
            if (aType === "oauth2_m2m") {
                const hasKey = Boolean(oauth2Status && oauth2Status.m2mKey && oauth2Status.m2mKey.hasPrivateKey);
                const m2mCid = env.m2mClientId || env.clientId || "";
                return (
                    typeof m2mCid === "string" && m2mCid.trim() !== "" &&
                    typeof env.certificateId === "string" && env.certificateId.trim() !== "" &&
                    hasKey
                );
            }
            // oauth2_auth_code
            const tokSt = oauth2Status
                ? (oauth2Status.authCodeTokenStatus || oauth2Status.tokenStatus || null)
                : null;
            const isAuthed = Boolean(
                tokSt &&
                (tokSt.hasAccessToken || tokSt.hasRefreshToken) &&
                (!tokSt.accessTokenExpired || (tokSt.hasRefreshToken && !tokSt.refreshTokenExpired))
            );
            const browserCid = env.browserClientId || env.clientId || "";
            return typeof browserCid === "string" && browserCid.trim() !== "" && isAuthed;
        }

        function renderFieldControlHtml(field, env, extraClass = "") {
            const val = env[field.key] ?? (field.defaultValue ?? "");
            const inputId = "env_field_" + field.key;
            const fieldClass = "form-field" + (extraClass ? " " + extraClass : "");

            if (field.type === "select" && Array.isArray(field.options)) {
                const optionsHtml = field.options.map(opt => {
                    const isSelected = String(val || field.defaultValue) === String(opt.value);
                    return \`<option value="\${escapeHtml(opt.value)}" \${isSelected ? "selected" : ""}>\${escapeHtml(opt.label)}</option>\`;
                }).join("");

                return \`
                    <div class="\${fieldClass}">
                        <label for="\${inputId}">
                            <span>\${escapeHtml(field.label)}\${field.required ? '<span class="req">*</span>' : ''}</span>
                        </label>
                        <select
                            id="\${inputId}"
                            onchange="updateEnvField('\${field.key}', this.value)"
                        >
                            \${optionsHtml}
                        </select>
                        \${field.helpText ? \`<div class="help-text">\${escapeHtml(field.helpText)}</div>\` : ""}
                    </div>
                \`;
            }

            const inputType = field.type === "secret" ? "password" : "text";
            const isRedirectUriField = field.key === "redirectUri";
            return \`
                <div class="\${fieldClass}">
                    <label for="\${inputId}">
                        <span>\${escapeHtml(field.label)}\${field.required ? '<span class="req">*</span>' : ''}</span>
                        \${isRedirectUriField ? \`<button type="button" class="reset-link" onclick="copyTextToClipboard('\${escapeHtml(val || appState.defaultOAuth2RedirectUri)}', 'Redirect URI copied to clipboard!')">Copy Redirect URI</button>\` : ""}
                    </label>
                    <div class="input-wrap \${field.type === 'secret' ? 'has-secret' : ''}">
                        <input
                            type="\${inputType}"
                            id="\${inputId}"
                            value="\${escapeHtml(val)}"
                            placeholder="\${escapeHtml(field.placeholder || '')}"
                            oninput="updateEnvField('\${field.key}', this.value)"
                        />
                        \${field.type === "secret" ? \`<button type="button" class="secret-toggle" onclick="toggleSecretVisibility('\${inputId}', this)">Show</button>\` : ""}
                    </div>
                    \${field.helpText ? \`<div class="help-text">\${escapeHtml(field.helpText)}</div>\` : ""}
                </div>
            \`;
        }

        function renderEnvEditor() {
            const container = document.getElementById("envEditorArea");
            if (!selectedEnvName || !appState.environments[selectedEnvName]) {
                container.innerHTML = \`
                    <div class="empty-state">
                        <h3>No Environment Selected</h3>
                        <p>Create your first NetSuite environment to configure credentials, schema databases, and tool profiles. When you click Save Changes, the config folder and JSON files will be created automatically.</p>
                        <button class="btn btn-primary" onclick="addNewEnvironment()">+ Create Environment</button>
                    </div>
                \`;
                return;
            }

            const env = appState.environments[selectedEnvName];
            ensureEnvironmentProfiles(env);
            const currentAuthType = (env.authType === "oauth2_m2m" || env.authType === "oauth2_auth_code")
                ? env.authType
                : "tba";
            env.authType = currentAuthType;
            if (currentAuthType === "oauth2_auth_code" && (!env.redirectUri || String(env.redirectUri).trim() === "")) {
                env.redirectUri = appState.defaultOAuth2RedirectUri || "http://127.0.0.1:45821/oauth2/callback";
            }

            const selectedProfileName = getSelectedProfileName(selectedEnvName);
            const activeProf = env.profiles[selectedProfileName] || env.profiles[DEFAULT_PROFILE_NAME];

            const isEnvActive = selectedEnvName === appState.activeEnvironment;
            const isProfileActive = isEnvActive && (appState.activeProfile || DEFAULT_PROFILE_NAME) === selectedProfileName;
            const sdfIdMissing = !env.sdfId || String(env.sdfId).trim() === "";

            const allFields = appState.schema.environmentCredentialFields || [];
            const fieldByKey = {};
            allFields.forEach(f => { fieldByKey[f.key] = f; });

            // Group 1: Shared General & Endpoint fields (accountId, scriptId, deploymentId, sdfId)
            const sharedFieldKeys = ["accountId", "scriptId", "deploymentId", "sdfId"];
            let sharedFieldsHtml = "";
            sharedFieldKeys.forEach(k => {
                if (fieldByKey[k]) {
                    sharedFieldsHtml += renderFieldControlHtml(fieldByKey[k], env);
                }
            });

            // Group 2: Prominent Authentication Type selector + Type-Specific fields
            const authTypeField = fieldByKey["authType"];
            const authTypeSelectorHtml = authTypeField
                ? renderFieldControlHtml(authTypeField, env, "full-width")
                : "";

            let authSpecificFieldsHtml = "";
            allFields.forEach(field => {
                if (field.key === "authType" || sharedFieldKeys.includes(field.key)) {
                    return;
                }
                if (Array.isArray(field.authTypes) && !field.authTypes.includes(currentAuthType)) {
                    return;
                }
                const extraClass = (field.key === "privateKeyPath" || field.key === "redirectUri") ? "full-width" : "";
                authSpecificFieldsHtml += renderFieldControlHtml(field, env, extraClass);
            });

            // Build OAuth 2.0 helper panel for M2M or Browser Auth Code
            const oauth2Status = (appState.oauth2StatusByEnv && appState.oauth2StatusByEnv[selectedEnvName]) || null;
            let oauth2HelperPanelHtml = "";

            if (currentAuthType === "oauth2_m2m") {
                const keyMeta = oauth2Status && oauth2Status.m2mKey ? oauth2Status.m2mKey : null;
                const hasKey = Boolean(keyMeta && keyMeta.hasPrivateKey);
                const hasCert = Boolean(keyMeta && keyMeta.hasCertificate);
                const tokSt = oauth2Status
                    ? (oauth2Status.m2mTokenStatus || oauth2Status.tokenStatus || null)
                    : null;

                const keyBadge = hasKey
                    ? '<span class="badge badge-active">✓ Private Key Ready (0600)</span>'
                    : '<span class="badge badge-warning">Private Key Not Configured</span>';
                const certBadge = hasCert
                    ? '<span class="badge badge-active">✓ Public Certificate Ready</span>'
                    : '';

                let keyDetailsHtml = "";
                if (hasKey && keyMeta) {
                    keyDetailsHtml = \`
                        <div class="db-meta" style="margin-top:8px;">
                            <div><strong>Key Algorithm:</strong> \${escapeHtml(keyMeta.algorithm || "RSA / ECDSA")}</div>
                            \${keyMeta.privateKeyPath ? \`<div><strong>Private Key File:</strong> <code>\${escapeHtml(keyMeta.privateKeyPath)}</code> <em>(write-only, never sent to browser)</em></div>\` : ""}
                            \${keyMeta.validTo ? \`<div><strong>Certificate Valid Until:</strong> \${escapeHtml(keyMeta.validTo)}</div>\` : ""}
                            \${(tokSt && tokSt.hasAccessToken && !tokSt.accessTokenExpired && tokSt.expiresAt)
                                ? \`<div><strong>Cached Bearer Token:</strong> Valid until \${escapeHtml(formatTimestamp(tokSt.expiresAt))}</div>\`
                                : ""
                            }
                        </div>
                    \`;
                } else {
                    keyDetailsHtml = \`
                        <div class="db-meta" style="margin-top:8px;">
                            <div>No M2M private key is stored for <strong>\${escapeHtml(selectedEnvName)}</strong> yet.</div>
                            <div style="margin-top:4px;">
                                <strong>Quick Setup:</strong>
                                1) Click <strong>Generate Keypair &amp; Download Certificate (.pem)</strong> below.
                                2) In NetSuite, go to <em>Setup &gt; Integration &gt; OAuth 2.0 Client Credentials (M2M) Setup &gt; Create New</em> and upload the downloaded <code>.pem</code> file.
                                3) Copy the resulting <strong>Certificate ID</strong> from NetSuite into the field above.
                            </div>
                        </div>
                    \`;
                }

                oauth2HelperPanelHtml = \`
                    <div class="db-box" style="margin-top: 16px;">
                        <div>
                            <div class="db-box-header">
                                <span class="db-box-title">OAuth 2.0 M2M Certificate &amp; Private Key</span>
                                <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                                    \${keyBadge}
                                    \${certBadge}
                                </div>
                            </div>
                            \${keyDetailsHtml}
                        </div>
                        <div class="db-actions" style="margin-top: 12px;">
                            <button
                                type="button"
                                class="btn btn-sm \${!hasKey ? 'btn-primary' : ''}"
                                id="genM2MCertBtn"
                                onclick="generateAndDownloadM2MCert()"
                                title="Generates an RSA-3072 keypair + 2-year X.509 certificate, saves the private key with 0600 permissions, and downloads the public .pem certificate for NetSuite"
                            >
                                \${hasKey ? "Regenerate Keypair & Download Certificate (.pem)" : "Generate Keypair & Download Certificate (.pem)"}
                            </button>
                            <div class="db-actions-group">
                                \${hasCert ? \`
                                <button
                                    type="button"
                                    class="btn btn-sm btn-ghost"
                                    onclick="downloadM2MCert()"
                                    title="Download the public X.509 certificate (.pem) to upload into NetSuite"
                                >
                                    Download Public Certificate (.pem)
                                </button>
                                \` : ""}
                                <button
                                    type="button"
                                    class="btn btn-sm btn-ghost"
                                    onclick="triggerM2MKeyFilePicker()"
                                    title="Upload an existing RSA or ECDSA private key (.pem) that you already registered in NetSuite"
                                >
                                    Upload Existing Private Key (.pem)...
                                </button>
                            </div>
                        </div>
                        <div id="oauth2ActionResult" class="test-result"></div>
                    </div>
                \`;
            } else if (currentAuthType === "oauth2_auth_code") {
                const tokSt = oauth2Status
                    ? (oauth2Status.authCodeTokenStatus || oauth2Status.tokenStatus || null)
                    : null;
                const isAuthorized = Boolean(
                    tokSt &&
                    (tokSt.hasAccessToken || tokSt.hasRefreshToken) &&
                    (!tokSt.accessTokenExpired || (tokSt.hasRefreshToken && !tokSt.refreshTokenExpired))
                );
                const hasRefresh = Boolean(tokSt && tokSt.hasRefreshToken);
                const refreshExpired = Boolean(tokSt && tokSt.refreshTokenExpired);
                const effectiveRedirectUri = env.redirectUri || appState.defaultOAuth2RedirectUri || "http://127.0.0.1:45821/oauth2/callback";

                let statusBadge = '<span class="badge badge-warning">Not Yet Authorized</span>';
                if (isAuthorized) {
                    statusBadge = '<span class="badge badge-active">✓ Authorized</span>';
                } else if (refreshExpired || (tokSt && tokSt.lastError)) {
                    statusBadge = '<span class="badge badge-destructive">Expired — Re-Authorize Required</span>';
                }

                let tokenDetailsHtml = "";
                if (isAuthorized && tokSt) {
                    tokenDetailsHtml = \`
                        <div class="db-meta" style="margin-top:8px;">
                            \${tokSt.expiresAt ? \`<div><strong>Access Token Expires:</strong> \${escapeHtml(formatTimestamp(tokSt.expiresAt))} <em>(auto-refreshes automatically)</em></div>\` : ""}
                            \${tokSt.refreshExpiresAt ? \`<div><strong>7-Day Refresh Token Valid Until:</strong> \${escapeHtml(formatTimestamp(tokSt.refreshExpiresAt))}</div>\` : ""}
                            <div><strong>Callback Redirect URI:</strong> <code>\${escapeHtml(effectiveRedirectUri)}</code></div>
                        </div>
                    \`;
                } else {
                    tokenDetailsHtml = \`
                        <div class="db-meta" style="margin-top:8px;">
                            \${(tokSt && tokSt.lastError) ? \`<div style="color:#fca5a5; margin-bottom:4px;"><strong>Last Status:</strong> \${escapeHtml(tokSt.lastError)}</div>\` : ""}
                            <div>Click <strong>Authorize in Browser</strong> below (or run the <code>netsuite_authenticate</code> tool in your AI assistant) to sign in to NetSuite and grant access.</div>
                            <div style="margin-top:4px;">Ensure your NetSuite Integration Record has <strong>Authorization Code Grant</strong> checked and <strong>Redirect URI</strong> set to <code>\${escapeHtml(effectiveRedirectUri)}</code>.</div>
                        </div>
                    \`;
                }

                oauth2HelperPanelHtml = \`
                    <div class="db-box" style="margin-top: 16px;">
                        <div>
                            <div class="db-box-header">
                                <span class="db-box-title">OAuth 2.0 Browser Sign-In Status (PKCE)</span>
                                \${statusBadge}
                            </div>
                            \${tokenDetailsHtml}
                        </div>
                        <div class="db-actions" style="margin-top: 12px;">
                            <button
                                type="button"
                                class="btn btn-sm btn-primary"
                                id="browserAuthBtn"
                                onclick="authorizeEnvironmentInBrowser()"
                            >
                                \${isAuthorized ? "Re-Authorize in Browser" : "Authorize in Browser"}
                            </button>
                            <div class="db-actions-group">
                                <button
                                    type="button"
                                    class="btn btn-sm btn-ghost"
                                    onclick="copyTextToClipboard('\${escapeHtml(effectiveRedirectUri)}', 'Redirect URI copied to clipboard!')"
                                >
                                    Copy Redirect URI
                                </button>
                                \${(isAuthorized || hasRefresh) ? \`
                                <button
                                    type="button"
                                    class="btn btn-sm btn-danger"
                                    onclick="revokeEnvironmentTokens()"
                                >
                                    Clear Stored Tokens
                                </button>
                                \` : ""}
                            </div>
                        </div>
                        <div id="oauth2ActionResult" class="test-result"></div>
                    </div>
                \`;
            }

            // Profile selector dropdown options
            const profileNames = Object.keys(env.profiles);
            const rememberedProfileName = getRememberedOrDefaultProfileName(selectedEnvName);
            const activeOrRememberedProfName = isEnvActive
                ? (appState.activeProfile || DEFAULT_PROFILE_NAME)
                : rememberedProfileName;

            let profileOptionsHtml = "";
            let headerProfileOptionsHtml = "";
            profileNames.forEach(pName => {
                const isSelected = pName === selectedProfileName;
                const isThisActive = isEnvActive && (appState.activeProfile || DEFAULT_PROFILE_NAME) === pName;
                const isThisRemembered = !isEnvActive && rememberedProfileName === pName;
                const optionLabel = isThisActive
                    ? \`\${pName} (Active)\`
                    : (isThisRemembered ? \`\${pName} (Last active)\` : pName);
                profileOptionsHtml += \`
                    <option value="\${escapeHtml(pName)}" \${isSelected ? 'selected' : ''}>
                        \${escapeHtml(optionLabel)}
                    </option>
                \`;

                const isHeaderSelected = pName === activeOrRememberedProfName;
                headerProfileOptionsHtml += \`
                    <option value="\${escapeHtml(pName)}" \${isHeaderSelected ? 'selected' : ''}>
                        \${escapeHtml(pName)}
                    </option>
                \`;
            });

            // Preset buttons
            const presets = Array.isArray(appState.schema.profilePresets) ? appState.schema.profilePresets : [];
            const presetsHtml = presets.map(preset => \`
                <button
                    type="button"
                    class="btn btn-sm"
                    onclick="applyPresetToSelectedProfile('\${escapeHtml(preset.id)}')"
                    title="\${escapeHtml(preset.description)}"
                >\${escapeHtml(preset.title)}</button>
            \`).join("");

            // Build categories & tools sections
            const selectableTools = appState.schema.tools || [];
            const definedCategories = Array.isArray(appState.schema.toolCategories) && appState.schema.toolCategories.length > 0
                ? appState.schema.toolCategories
                : [
                    { id: "table_discovery", title: "Table & Schema Discovery", description: "" },
                    { id: "data_operations", title: "Data Querying & Record Operations", description: "" },
                    { id: "report_creation", title: "Report Creation (Saved Searches & Datasets)", description: "" },
                    { id: "script_execution", title: "Script Execution & Log Inspection", description: "" },
                    { id: "sdf_file_deployment", title: "File Cabinet & SDF Files", description: "" },
                    { id: "script_management", title: "Script Management", description: "" },
                    { id: "custom_objects", title: "Custom Objects (Records & Lists)", description: "" },
                    { id: "translations", title: "Translation Collections", description: "" },
                    { id: "templates", title: "Templates (Advanced PDF & Email)", description: "" }
                ];

            const categoryList = [...definedCategories];
            const knownCategoryIds = new Set(categoryList.map(c => c.id));
            if (selectableTools.some(t => !t.category || !knownCategoryIds.has(t.category))) {
                categoryList.push({ id: "other", title: "Other Tools", description: "" });
            }

            let totalBaselineEnabledCount = 0;
            let toolsSectionsHtml = "";
            let destructiveExceptionTools = [];
            let sdfExceptionTools = [];

            categoryList.forEach(cat => {
                const sectionTools = selectableTools.filter(t => {
                    const toolCat = (t.category && knownCategoryIds.has(t.category)) ? t.category : "other";
                    return toolCat === cat.id;
                });

                if (sectionTools.length === 0) {
                    return;
                }

                const isCategoryBlocked = Array.isArray(activeProf.blockedCategories) && activeProf.blockedCategories.includes(cat.id);
                const isCategoryEnabled = !isCategoryBlocked && Array.isArray(activeProf.enabledCategories) && activeProf.enabledCategories.includes(cat.id);
                let sectionEnabledCount = 0;
                let sectionBlockedCount = 0;
                let sectionExceptionCount = 0;
                let sectionDisabledInEnabledCatCount = 0;
                let sectionRowsHtml = "";

                sectionTools.forEach(tool => {
                    const isExplicitlyBlocked = Array.isArray(activeProf.blockedTools) && activeProf.blockedTools.includes(tool.name);
                    const isExplicitlyAllowed = !isExplicitlyBlocked && Array.isArray(activeProf.allowedTools) && activeProf.allowedTools.includes(tool.name);
                    const isExplicitlyEnabled = Array.isArray(activeProf.enabledTools) && activeProf.enabledTools.includes(tool.name);
                    const isExplicitlyDisabled = Array.isArray(activeProf.disabledTools) && activeProf.disabledTools.includes(tool.name);

                    const subjectToDestructiveGuardrail = tool.isDestructive && activeProf.disableDestructive === true;
                    const subjectToSdfGuardrail = tool.requiresSdf && activeProf.disableSdf === true;
                    const subjectToActiveGuardrail = subjectToDestructiveGuardrail || subjectToSdfGuardrail;

                    const lockedByDestructive = subjectToDestructiveGuardrail && !isExplicitlyAllowed;
                    const lockedBySdfSetting = subjectToSdfGuardrail && !isExplicitlyAllowed;
                    const lockedByMissingSdfId = tool.requiresSdf && sdfIdMissing;
                    const isHardGuardrailLocked = isCategoryBlocked || lockedByDestructive || lockedBySdfSetting || lockedByMissingSdfId;

                    const isGuardrailExceptionActive =
                        !isCategoryBlocked &&
                        !lockedByMissingSdfId &&
                        !isExplicitlyBlocked &&
                        subjectToActiveGuardrail &&
                        isExplicitlyAllowed;

                    if (isGuardrailExceptionActive) {
                        sectionExceptionCount++;
                        if (subjectToDestructiveGuardrail) {
                            destructiveExceptionTools.push(tool.name);
                        }
                        if (subjectToSdfGuardrail) {
                            sdfExceptionTools.push(tool.name);
                        }
                    }

                    if (isExplicitlyBlocked || isHardGuardrailLocked) {
                        sectionBlockedCount++;
                    } else if (isCategoryEnabled && isExplicitlyDisabled) {
                        sectionDisabledInEnabledCatCount++;
                    }

                    let lockReasons = [];
                    if (isCategoryBlocked) {
                        lockReasons.push("Locked because entire category is Blocked");
                    }
                    if (lockedByDestructive) {
                        lockReasons.push("Locked by 'Disable Destructive Tools' guardrail (check 'Allow Exception' to override for this tool)");
                    }
                    if (lockedBySdfSetting) {
                        lockReasons.push("Locked by 'Disable SDF Tools' guardrail (check 'Allow Exception' to override for this tool)");
                    } else if (lockedByMissingSdfId) {
                        lockReasons.push("Locked because 'SDF Auth ID' is not configured");
                    }
                    if (isExplicitlyBlocked) {
                        lockReasons.push("Hard-blocked in blockedTools (cannot be dynamically activated)");
                    }

                    let exceptionNotes = [];
                    if (isGuardrailExceptionActive) {
                        const bypassedNames = [];
                        if (subjectToDestructiveGuardrail) bypassedNames.push("'Disable Destructive Tools'");
                        if (subjectToSdfGuardrail) bypassedNames.push("'Disable SDF Tools'");
                        exceptionNotes.push("Exempted from " + bypassedNames.join(" & ") + " guardrail in this profile");
                    }

                    const isEffectiveBaselineEnabled =
                        !isHardGuardrailLocked &&
                        !isExplicitlyBlocked &&
                        (isCategoryEnabled ? !isExplicitlyDisabled : isExplicitlyEnabled);

                    if (isEffectiveBaselineEnabled) {
                        sectionEnabledCount++;
                        totalBaselineEnabledCount++;
                    }

                    const isToggleLocked = isHardGuardrailLocked || isExplicitlyBlocked;
                    const showExceptionControl = !isCategoryBlocked && !lockedByMissingSdfId && subjectToActiveGuardrail && !isExplicitlyBlocked;

                    let actionPillHtml = "";
                    if (showExceptionControl) {
                        const bypassedLabel = (subjectToDestructiveGuardrail && subjectToSdfGuardrail)
                            ? "Disable Destructive & SDF Tools guardrails"
                            : (subjectToDestructiveGuardrail ? "Disable Destructive Tools guardrail" : "Disable SDF Tools guardrail");
                        actionPillHtml = \`
                            <label
                                class="exception-pill \${isExplicitlyAllowed ? 'active' : ''}"
                                title="Exempt this tool from the \${escapeHtml(bypassedLabel)} so it can be used in this profile"
                            >
                                <input
                                    type="checkbox"
                                    \${isExplicitlyAllowed ? "checked" : ""}
                                    onchange="toggleIndividualToolGuardrailException('\${tool.name}', this.checked)"
                                />
                                <span>\${isExplicitlyAllowed ? "Exception Allowed" : "Allow Exception"}</span>
                            </label>
                        \`;
                    } else {
                        actionPillHtml = \`
                            <label
                                class="block-pill \${isExplicitlyBlocked ? 'active' : ''} \${isCategoryBlocked ? 'disabled-pill' : ''}"
                                title="Hard-block this tool so it is never enabled at startup or via dynamic session activation"
                            >
                                <input
                                    type="checkbox"
                                    \${isExplicitlyBlocked ? "checked" : ""}
                                    \${isCategoryBlocked ? "disabled" : ""}
                                    onchange="toggleIndividualToolBlocked('\${tool.name}', this.checked)"
                                />
                                <span>Block</span>
                            </label>
                        \`;
                    }

                    sectionRowsHtml += \`
                        <div class="tool-list-row \${isToggleLocked ? 'locked' : ''}">
                            <div class="toggle-info">
                                <div class="toggle-title">
                                    <code>\${escapeHtml(tool.name)}</code>
                                    \${tool.isDestructive ? '<span class="badge badge-destructive">Destructive</span>' : ''}
                                    \${tool.requiresSdf ? '<span class="badge badge-sdf">Requires SDF</span>' : ''}
                                    \${isGuardrailExceptionActive ? '<span class="badge badge-warning">Guardrail Exception</span>' : ''}
                                    \${(!isToggleLocked && ((isCategoryEnabled && isExplicitlyDisabled) || (!isCategoryEnabled && isExplicitlyEnabled)))
                                        ? '<span class="badge badge-override">Custom</span>'
                                        : ''
                                    }
                                </div>
                                <div class="toggle-desc" title="\${escapeHtml(tool.description)}">\${escapeHtml(tool.description)}</div>
                                \${lockReasons.length > 0 ? \`<div class="toggle-note">🔒 \${escapeHtml(lockReasons.join(" • "))}</div>\` : ''}
                                \${exceptionNotes.length > 0 ? \`<div class="toggle-note">⚠️ \${escapeHtml(exceptionNotes.join(" • "))}</div>\` : ''}
                            </div>
                            <div class="row-controls">
                                \${actionPillHtml}
                                <label
                                    class="switch"
                                    title="\${isToggleLocked ? escapeHtml(lockReasons.join(', ')) : 'Toggle whether this tool is enabled at session startup (when off, it remains available on-demand if Dynamic Activation is enabled)'}"
                                >
                                    <input
                                        type="checkbox"
                                        \${isEffectiveBaselineEnabled ? "checked" : ""}
                                        \${isToggleLocked ? "disabled" : ""}
                                        onchange="toggleIndividualToolStartup('\${tool.name}', '\${escapeHtml(cat.id)}', this.checked)"
                                    />
                                    <span class="slider"></span>
                                </label>
                            </div>
                        </div>
                    \`;
                });

                const isDetailsOpen = openCategoryDetails.has(cat.id);
                let catBadgeHtml = "";
                if (isCategoryBlocked) {
                    catBadgeHtml = '<span class="badge badge-destructive">Blocked</span>';
                } else if (!isCategoryEnabled && activeProf.allowDynamicActivation !== false && sectionEnabledCount === 0) {
                    catBadgeHtml = '<span class="badge badge-override">On-Demand</span>';
                }

                toolsSectionsHtml += \`
                    <div
                        id="tool_cat_section_\${escapeHtml(cat.id)}"
                        class="tool-section \${isCategoryBlocked ? 'cat-blocked' : (isCategoryEnabled ? 'cat-enabled' : '')} \${isDetailsOpen ? 'is-open' : ''}"
                    >
                        <div
                            class="tool-section-header"
                            onclick="toggleCategoryDrawer('\${escapeHtml(cat.id)}')"
                            title="Click to expand or collapse individual tools in \${escapeHtml(cat.title)}"
                        >
                            <div class="tool-section-title-wrap">
                                <div class="tool-section-title-line">
                                    <span class="cat-chevron">▶</span>
                                    <span class="tool-section-title">\${escapeHtml(cat.title)}</span>
                                    <span class="count-pill \${sectionEnabledCount > 0 ? 'has-active' : ''}">
                                        \${sectionEnabledCount} / \${sectionTools.length} active
                                    </span>
                                    \${catBadgeHtml}
                                    \${sectionExceptionCount > 0 && !isCategoryBlocked ? \`<span class="badge badge-warning">\${sectionExceptionCount} \${sectionExceptionCount === 1 ? 'exception' : 'exceptions'}</span>\` : ''}
                                    \${sectionBlockedCount > 0 && !isCategoryBlocked ? \`<span class="badge badge-destructive">\${sectionBlockedCount} blocked</span>\` : ''}
                                </div>
                                \${cat.description ? \`<div class="tool-section-desc">\${escapeHtml(cat.description)}</div>\` : ''}
                            </div>
                            <div class="tool-section-actions" onclick="event.stopPropagation()">
                                <label
                                    class="block-pill \${isCategoryBlocked ? 'active' : ''}"
                                    title="Hard-block this entire category so none of its tools can be enabled at startup or via dynamic session activation"
                                >
                                    <input
                                        type="checkbox"
                                        \${isCategoryBlocked ? "checked" : ""}
                                        onchange="toggleBlockCategory('\${escapeHtml(cat.id)}', this.checked)"
                                    />
                                    <span>Block</span>
                                </label>
                                <label
                                    class="switch"
                                    title="\${isCategoryBlocked ? 'Unblock category first to enable it at startup' : 'Toggle whether this category is enabled at session startup'}"
                                >
                                    <input
                                        type="checkbox"
                                        \${isCategoryEnabled ? "checked" : ""}
                                        \${isCategoryBlocked ? "disabled" : ""}
                                        onchange="toggleProfileCategory('\${escapeHtml(cat.id)}', this.checked)"
                                    />
                                    <span class="slider"></span>
                                </label>
                            </div>
                        </div>
                        <div class="tool-section-body">
                            \${sectionRowsHtml}
                        </div>
                    </div>
                \`;
            });

            // System tools count: list_environments, switch_environment, open_settings, authenticate (+ manage_toolsets when dynamic activation is on)
            const systemToolsCount = activeProf.allowDynamicActivation !== false ? 5 : 4;
            const totalInitialTools = totalBaselineEnabledCount + systemToolsCount;
            const isHeavyContext = totalInitialTools > 20;

            const currentEnvSubTab = getSelectedEnvSubTab(selectedEnvName, env);
            const isReady = isEnvironmentAuthAndConfigReady(selectedEnvName, env);
            const authTypeShortLabel =
                currentAuthType === "oauth2_m2m"
                    ? "OAuth 2.0 M2M"
                    : currentAuthType === "oauth2_auth_code"
                        ? "OAuth 2.0 Browser"
                        : "OAuth 1.0a TBA";

            const tokStForHeader = oauth2Status
                ? (oauth2Status.authCodeTokenStatus || oauth2Status.tokenStatus || null)
                : null;
            const isBrowserAuthedForHeader = Boolean(
                tokStForHeader &&
                (tokStForHeader.hasAccessToken || tokStForHeader.hasRefreshToken) &&
                (!tokStForHeader.accessTokenExpired || (tokStForHeader.hasRefreshToken && !tokStForHeader.refreshTokenExpired))
            );
            const hasM2MKeyForHeader = Boolean(oauth2Status && oauth2Status.m2mKey && oauth2Status.m2mKey.hasPrivateKey);

            let authStatusSmallBadge = "";
            if (currentAuthType === "oauth2_auth_code") {
                authStatusSmallBadge = isBrowserAuthedForHeader
                    ? '<span class="badge badge-active">✓ Authorized</span>'
                    : '<span class="badge badge-warning">Sign-In Required</span>';
            } else if (currentAuthType === "oauth2_m2m") {
                authStatusSmallBadge = (hasM2MKeyForHeader && isReady)
                    ? '<span class="badge badge-active">✓ Key Ready</span>'
                    : '<span class="badge badge-warning">Setup Needed</span>';
            } else {
                authStatusSmallBadge = isReady
                    ? '<span class="badge badge-active">✓ Configured</span>'
                    : '<span class="badge badge-warning">Setup Needed</span>';
            }

            const summaryPillsHtml = \`
                <div class="env-header-meta-group">
                    <span class="env-summary-pill clickable-pill" onclick="switchEnvSubTab('connection')" title="Click to edit Connection & Auth Settings">
                        <span>Account:</span>
                        <strong>\${escapeHtml(env.accountId || "Not set")}</strong>
                    </span>
                    <span class="env-summary-pill clickable-pill" onclick="switchEnvSubTab('connection')" title="Click to edit Connection & Auth Settings">
                        <span>Auth:</span>
                        <strong>\${escapeHtml(authTypeShortLabel)}</strong>
                    </span>
                </div>
            \`;

            const schemaSubTabBadgeHtml = getSchemaSubTabBadgeHtml(selectedEnvName);
            const profileCount = profileNames.length;
            const toolsSubTabBadgeHtml = \`<span class="badge badge-override" style="text-transform:none;">\${profileCount} \${profileCount === 1 ? 'profile' : 'profiles'}</span>\`;

            container.innerHTML = \`
                <div class="card env-workspace-card">
                    <div class="env-header-top-row">
                        <div class="env-header-title-group" style="gap: 12px;">
                            <h3>Environment: \${escapeHtml(selectedEnvName)}</h3>
                            \${isEnvActive
                                ? \`<div class="env-active-switcher" title="Active environment. Select a profile to switch immediately.">
                                    <span class="env-active-switcher-label">✓ Active</span>
                                    <span class="env-switcher-divider"></span>
                                    <span class="env-switcher-sublabel">Profile:</span>
                                    <select
                                        class="env-header-profile-select"
                                        onchange="setAsActiveEnvironmentAndProfile('\${escapeHtml(selectedEnvName)}', this.value)"
                                        aria-label="Active profile for \${escapeHtml(selectedEnvName)}"
                                    >
                                        \${headerProfileOptionsHtml}
                                    </select>
                                </div>\`
                                : \`<div class="env-inactive-switcher" title="Activate this environment using its remembered (or chosen) profile">
                                    <button
                                        type="button"
                                        class="btn btn-sm btn-primary"
                                        onclick="setAsActiveEnvironmentAndProfile('\${escapeHtml(selectedEnvName)}', document.getElementById('header_inactive_prof_select')?.value || '\${escapeHtml(rememberedProfileName)}')"
                                    >
                                        Set as Active
                                    </button>
                                    <span class="env-switcher-divider"></span>
                                    <span class="env-switcher-sublabel">Profile:</span>
                                    <select
                                        id="header_inactive_prof_select"
                                        class="env-header-profile-select"
                                        onchange="handleHeaderInactiveProfilePreviewChange('\${escapeHtml(selectedEnvName)}', this.value)"
                                        aria-label="Profile to activate for \${escapeHtml(selectedEnvName)}"
                                    >
                                        \${headerProfileOptionsHtml}
                                    </select>
                                </div>\`
                            }
                        </div>
                        <div class="env-header-actions">
                            \${currentAuthType === "oauth2_auth_code"
                                ? \`<button
                                    type="button"
                                    class="btn btn-sm \${!isBrowserAuthedForHeader ? 'btn-primary' : ''}"
                                    onclick="authorizeEnvironmentInBrowser()"
                                >
                                    \${isBrowserAuthedForHeader ? "Re-Authorize in Browser" : "Authorize in Browser"}
                                </button>\`
                                : ""
                            }
                            <button type="button" class="btn btn-sm" id="testConnBtn" onclick="testCurrentEnvironmentConnection()">Test Connection</button>
                        </div>
                    </div>

                    <div class="env-header-second-row">
                        \${summaryPillsHtml}
                    </div>

                    <div id="restletVersionWarningContainer">\${getRestletVersionBannerHtml(selectedEnvName)}</div>

                    <div id="testConnResult" class="test-result"></div>

                    <div class="env-subtabs" role="tablist">
                        <button
                            type="button"
                            role="tab"
                            class="env-subtab-btn \${currentEnvSubTab === 'tools' ? 'active' : ''}"
                            onclick="switchEnvSubTab('tools')"
                        >
                            <div class="env-subtab-title-line">
                                <svg viewBox="0 0 24 24">
                                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                                </svg>
                                <span>Tool Profiles</span>
                            </div>
                            <div class="env-subtab-badge-line">
                                \${toolsSubTabBadgeHtml}
                            </div>
                        </button>
                        <button
                            type="button"
                            role="tab"
                            class="env-subtab-btn \${currentEnvSubTab === 'schema' ? 'active' : ''}"
                            onclick="switchEnvSubTab('schema')"
                        >
                            <div class="env-subtab-title-line">
                                <svg viewBox="0 0 24 24">
                                    <ellipse cx="12" cy="5" rx="9" ry="3"></ellipse>
                                    <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"></path>
                                    <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path>
                                </svg>
                                <span>Schema &amp; Vector DB</span>
                            </div>
                            <div class="env-subtab-badge-line" id="envSubTabSchemaBadge">
                                \${schemaSubTabBadgeHtml}
                            </div>
                        </button>
                        <button
                            type="button"
                            role="tab"
                            class="env-subtab-btn \${currentEnvSubTab === 'connection' ? 'active' : ''}"
                            onclick="switchEnvSubTab('connection')"
                        >
                            <div class="env-subtab-title-line">
                                <svg viewBox="0 0 24 24">
                                    <circle cx="12" cy="12" r="3"></circle>
                                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
                                </svg>
                                <span>Connection &amp; Auth</span>
                            </div>
                            <div class="env-subtab-badge-line">
                                \${authStatusSmallBadge}
                            </div>
                        </button>
                    </div>

                    <div class="env-tab-body" style="display: \${currentEnvSubTab === 'connection' ? 'block' : 'none'};">
                        <div class="card-header">
                            <div>
                                <h3>Connection &amp; Authentication Settings</h3>
                                <p>Configure NetSuite account endpoints, SDF CLI authentication ID, and RESTlet API credentials for <strong>\${escapeHtml(selectedEnvName)}</strong>.</p>
                            </div>
                            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                                <button type="button" class="btn btn-sm" onclick="promptRenameEnvironment('\${escapeHtml(selectedEnvName)}')">Rename Environment...</button>
                                <button type="button" class="btn btn-sm btn-danger" onclick="deleteEnvironment('\${escapeHtml(selectedEnvName)}')">Delete Environment</button>
                            </div>
                        </div>

                        <div class="env-subsection-header" style="margin-top: 0;">
                            <h4 class="env-subsection-title">1. General &amp; Endpoint Settings</h4>
                        </div>

                        <div class="form-grid">
                            \${sharedFieldsHtml}
                        </div>

                        <div class="env-subsection">
                            <div class="env-subsection-header">
                                <h4 class="env-subsection-title">2. NetSuite API Authentication</h4>
                            </div>

                            <div class="auth-type-box">
                                <div class="form-grid">
                                    \${authTypeSelectorHtml}
                                </div>
                            </div>

                            <div class="form-grid">
                                \${authSpecificFieldsHtml}
                            </div>

                            \${oauth2HelperPanelHtml}
                        </div>
                    </div>

                    <div class="env-tab-body" style="display: \${currentEnvSubTab === 'schema' ? 'block' : 'none'};">
                        <div class="card-header">
                            <div>
                                <h3>Schema &amp; Vector Database</h3>
                                <p>Load the exported NetSuite SQLite schema database (<code>\${escapeHtml(selectedEnvName)}.db</code>) and build the LanceDB vector index (<code>\${escapeHtml(selectedEnvName)}.lance</code>) shared across all profiles in this environment.</p>
                            </div>
                        </div>
                        <div id="dbStatusCardBody"></div>
                    </div>

                    <div class="env-tab-body" style="display: \${currentEnvSubTab === 'tools' ? 'block' : 'none'};">
                        <div class="profile-bar">
                            <div class="profile-selector-group">
                                <label for="profile_select_input" style="font-size:0.82rem; font-weight:500; color:var(--text-secondary);">Editing Profile:</label>
                                <select
                                    id="profile_select_input"
                                    class="profile-select"
                                    onchange="selectProfileTab(this.value)"
                                >
                                    \${profileOptionsHtml}
                                </select>
                                <button type="button" class="btn btn-sm" onclick="addNewProfile()">+ Add Profile</button>
                            </div>
                            \${selectedProfileName !== DEFAULT_PROFILE_NAME
                                ? \`<div style="display:flex; align-items:center; gap:8px;">
                                    <button type="button" class="btn btn-sm btn-danger" onclick="deleteSelectedProfile()">Delete Profile</button>
                                </div>\`
                                : ''
                            }
                        </div>

                        <div class="form-field full-width" style="margin-bottom: 16px;">
                            <label for="profile_desc_input">Profile Description</label>
                            <input
                                type="text"
                                id="profile_desc_input"
                                value="\${escapeHtml(activeProf.description || '')}"
                                placeholder="Optional description for this profile"
                                oninput="updateProfileDescription(this.value)"
                            />
                        </div>

                    <div class="preset-chips">
                        <span class="preset-label">Quick Apply Preset to <strong>\${escapeHtml(selectedProfileName)}</strong>:</span>
                        \${presetsHtml}
                    </div>

                    <div class="context-warning-box \${isHeavyContext ? 'heavy' : 'optimal'}">
                        <div>
                            <strong>\${totalInitialTools} tools enabled at session startup</strong>
                            (\${totalBaselineEnabledCount} domain tools + \${systemToolsCount} system tools).
                            \${isHeavyContext
                                ? " ⚠️ Having more than ~20 tools enabled simultaneously can increase token usage and degrade agent tool-selection accuracy. Consider disabling specialized categories and relying on Dynamic Toolset Activation."
                                : " ✓ Lightweight startup footprint for optimal agent accuracy and speed."
                            }
                        </div>
                    </div>

                    <h4 style="margin: 16px 0 10px; font-size: 0.92rem; color: var(--text-primary);">Hard Security Guardrails &amp; Dynamic Activation</h4>

                    <div class="toggle-row">
                        <div class="toggle-info">
                            <div class="toggle-title">
                                <span>Allow Dynamic Session Toolset Activation</span>
                                <span class="badge badge-override">Context Saver</span>
                            </div>
                            <div class="toggle-desc">When enabled, exposes <code>netsuite_manage_toolsets</code> so the AI assistant can temporarily activate inactive tool categories on-demand for the current chat session. Never bypasses <code>disableDestructive</code>, <code>disableSdf</code>, or <code>blockedTools</code> unless an explicit per-tool <strong>Allow Exception</strong> is checked below.</div>
                        </div>
                        <label class="switch">
                            <input
                                type="checkbox"
                                \${activeProf.allowDynamicActivation !== false ? "checked" : ""}
                                onchange="updateProfileFlag('allowDynamicActivation', this.checked)"
                            />
                            <span class="slider"></span>
                        </label>
                    </div>

                    <div class="toggle-row">
                        <div class="toggle-info">
                            <div class="toggle-title">
                                <span>Disable Destructive Tools</span>
                                <span class="badge badge-destructive">Hard Guardrail</span>
                                \${destructiveExceptionTools.length > 0 ? \`<span class="badge badge-warning">\${destructiveExceptionTools.length} \${destructiveExceptionTools.length === 1 ? 'Exception' : 'Exceptions'}</span>\` : ''}
                            </div>
                            <div class="toggle-desc">Hard-blocks all tools that create/modify records, upload files, deploy SDF objects, or run server-side functions. Cannot be overridden dynamically by the AI. Individual low-risk tools can be explicitly exempted below via <strong>Allow Exception</strong>. Recommended for Production.</div>
                            \${destructiveExceptionTools.length > 0 ? \`
                                <div class="guardrail-exception-box">
                                    <span>⚠️ <strong>Active exceptions (\${destructiveExceptionTools.length}):</strong> \${destructiveExceptionTools.map(t => '<code>' + escapeHtml(t) + '</code>').join(', ')}</span>
                                    <button type="button" class="reset-link" style="color:#fcd34d;" onclick="clearGuardrailExceptions('destructive')">Clear exceptions</button>
                                </div>
                            \` : ''}
                        </div>
                        <label class="switch">
                            <input
                                type="checkbox"
                                \${activeProf.disableDestructive === true ? "checked" : ""}
                                onchange="updateProfileFlag('disableDestructive', this.checked)"
                            />
                            <span class="slider danger-on"></span>
                        </label>
                    </div>

                    <div class="toggle-row">
                        <div class="toggle-info">
                            <div class="toggle-title">
                                <span>Disable SDF Tools</span>
                                <span class="badge badge-sdf">Hard Guardrail</span>
                                \${sdfExceptionTools.length > 0 ? \`<span class="badge badge-warning">\${sdfExceptionTools.length} \${sdfExceptionTools.length === 1 ? 'Exception' : 'Exceptions'}</span>\` : ''}
                            </div>
                            <div class="toggle-desc">Hard-blocks all SuiteCloud Development Framework (SDF) deployment and file upload tools. Cannot be overridden dynamically by the AI. Individual tools can be explicitly exempted below via <strong>Allow Exception</strong>.</div>
                            \${sdfIdMissing ? '<div class="toggle-note">ℹ️ Note: SDF Auth ID is currently blank, so SDF tools are automatically disabled.</div>' : ''}
                            \${sdfExceptionTools.length > 0 ? \`
                                <div class="guardrail-exception-box">
                                    <span>⚠️ <strong>Active exceptions (\${sdfExceptionTools.length}):</strong> \${sdfExceptionTools.map(t => '<code>' + escapeHtml(t) + '</code>').join(', ')}</span>
                                    <button type="button" class="reset-link" style="color:#fcd34d;" onclick="clearGuardrailExceptions('sdf')">Clear exceptions</button>
                                </div>
                            \` : ''}
                        </div>
                        <label class="switch">
                            <input
                                type="checkbox"
                                \${activeProf.disableSdf === true ? "checked" : ""}
                                onchange="updateProfileFlag('disableSdf', this.checked)"
                            />
                            <span class="slider danger-on"></span>
                        </label>
                    </div>

                    <h4 style="margin: 20px 0 8px; font-size: 0.92rem; color: var(--text-primary);">Tool Categories &amp; Individual Tool Overrides</h4>
                    <div class="help-text" style="margin-bottom: 10px;">
                        Toggle which categories are loaded at startup for the <strong>\${escapeHtml(selectedProfileName)}</strong> profile, or check <strong>Block</strong> to hard-block an entire category. Expand any category to toggle individual tools on/off at startup, hard-block specific tools, or check <strong>Allow Exception</strong> on a guardrail-locked tool to explicitly allow it.
                    </div>

                    <div class="categories-grid">
                        \${toolsSectionsHtml}
                    </div>
                    </div>
                </div>
            \`;

            renderDbStatusCardContent();
        }

        function toggleSecretVisibility(inputId, btn) {
            const input = document.getElementById(inputId);
            if (!input) return;
            if (input.type === "password") {
                input.type = "text";
                btn.textContent = "Hide";
            } else {
                input.type = "password";
                btn.textContent = "Show";
            }
        }

        function updateEnvField(key, value) {
            if (!selectedEnvName || !appState.environments[selectedEnvName]) return;
            const prevSdfEmpty = !appState.environments[selectedEnvName].sdfId || String(appState.environments[selectedEnvName].sdfId).trim() === "";
            appState.environments[selectedEnvName][key] = value;
            if (key === "accountId" || key === "scriptId" || key === "deploymentId" || key === "authType") {
                delete envRestletVersionCache[selectedEnvName];
            }
            markDirty(true);

            if (key === "authType") {
                if (value === "oauth2_auth_code" && !appState.environments[selectedEnvName].redirectUri) {
                    appState.environments[selectedEnvName].redirectUri =
                        appState.defaultOAuth2RedirectUri || "http://127.0.0.1:45821/oauth2/callback";
                }
                selectedEnvSubTabByEnv[selectedEnvName] = "connection";
                renderEnvSidebar();
                renderEnvEditor();
                void refreshOAuth2Status(selectedEnvName);
                return;
            }

            if (key === "sdfId") {
                const nowSdfEmpty = !value || String(value).trim() === "";
                if (prevSdfEmpty !== nowSdfEmpty) {
                    const cursorPos = document.getElementById("env_field_sdfId")?.selectionStart;
                    renderEnvEditor();
                    const input = document.getElementById("env_field_sdfId");
                    if (input) {
                        input.focus();
                        if (typeof cursorPos === "number") {
                            input.setSelectionRange(cursorPos, cursorPos);
                        }
                    }
                }
            }
        }

        async function refreshOAuth2Status(envName) {
            if (!envName) return;
            try {
                const res = await fetch("/api/oauth2/status?token=" + encodeURIComponent(SESSION_TOKEN) + "&env=" + encodeURIComponent(envName));
                if (!res.ok) return;
                const data = await res.json();
                if (data.success && data.status) {
                    if (!appState.oauth2StatusByEnv) appState.oauth2StatusByEnv = {};
                    appState.oauth2StatusByEnv[envName] = data.status;
                    if (selectedEnvName === envName) {
                        renderEnvEditor();
                        void ensureRestletVersionChecked(envName);
                    }
                }
            } catch {
                // ignore background status errors
            }
        }

        async function copyTextToClipboard(text, successMsg) {
            try {
                await navigator.clipboard.writeText(text);
                showInlineResult("oauth2ActionResult", "✓ " + (successMsg || "Copied to clipboard."), "ok", true);
            } catch {
                showInlineResult("oauth2ActionResult", "Copy this value: " + text, "ok", true);
            }
        }

        function downloadM2MCert(envNameOverride) {
            const envName = envNameOverride || selectedEnvName;
            if (!envName) return;
            const downloadUrl = "/api/oauth2/download-m2m-cert?token=" + encodeURIComponent(SESSION_TOKEN) + "&env=" + encodeURIComponent(envName);
            const link = document.createElement("a");
            link.href = downloadUrl;
            link.download = envName.replace(/[^a-zA-Z0-9._-]/g, "_") + "_m2m_cert.pem";
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        }

        async function generateAndDownloadM2MCert() {
            if (!selectedEnvName || !appState.environments[selectedEnvName]) return;
            const envName = selectedEnvName;
            const env = appState.environments[envName];
            const hasExistingKey = Boolean(appState.oauth2StatusByEnv?.[envName]?.m2mKey?.hasPrivateKey);

            if (hasExistingKey) {
                const ok = confirm(
                    "Generate a new M2M keypair and certificate for '" + envName + "'?\\n\\n" +
                    "This will overwrite the existing managed private key for '" + envName + "'. You will need to upload the newly downloaded .pem certificate to NetSuite and update your Certificate ID."
                );
                if (!ok) return;
            }

            const btn = document.getElementById("genM2MCertBtn");
            if (btn) {
                btn.disabled = true;
                btn.textContent = "Generating RSA-3072 Keypair...";
            }

            try {
                const res = await fetch("/api/oauth2/generate-m2m-cert?token=" + encodeURIComponent(SESSION_TOKEN) + "&env=" + encodeURIComponent(envName), {
                    method: "POST"
                });
                const data = await res.json();
                if (!res.ok || !data.success) {
                    throw new Error(data.error || ("HTTP " + res.status));
                }

                env.privateKeyPath = data.privateKeyPath;
                if (savedSnapshot && savedSnapshot.environments && savedSnapshot.environments[envName]) {
                    savedSnapshot.environments[envName].privateKeyPath = data.privateKeyPath;
                }
                if (!appState.oauth2StatusByEnv) appState.oauth2StatusByEnv = {};
                appState.oauth2StatusByEnv[envName] = data.status;

                renderEnvEditor();
                downloadM2MCert(envName);
                showInlineResult(
                    "oauth2ActionResult",
                    "✓ " + data.message + " Your browser is downloading the public certificate (.pem) to upload into NetSuite.",
                    "ok",
                    true
                );
            } catch (err) {
                if (btn) {
                    btn.disabled = false;
                    btn.textContent = "Generate Keypair & Download Certificate (.pem)";
                }
                showInlineResult(
                    "oauth2ActionResult",
                    "✗ Failed to generate M2M keypair: " + err.message,
                    "err",
                    true
                );
            }
        }

        function triggerM2MKeyFilePicker() {
            const input = document.getElementById("m2mPrivateKeyInput");
            if (!input) return;
            input.value = "";
            input.click();
        }

        async function handleM2MKeyFilePicked(inputEl) {
            const file = inputEl.files && inputEl.files[0];
            if (!file || !selectedEnvName) return;
            const envName = selectedEnvName;
            const env = appState.environments[envName];

            try {
                const pemText = await file.text();
                const res = await fetch("/api/oauth2/upload-m2m-key?token=" + encodeURIComponent(SESSION_TOKEN) + "&env=" + encodeURIComponent(envName), {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ privateKeyPem: pemText })
                });
                const data = await res.json();
                if (!res.ok || !data.success) {
                    throw new Error(data.error || ("HTTP " + res.status));
                }

                if (env) {
                    env.privateKeyPath = data.privateKeyPath;
                }
                if (savedSnapshot && savedSnapshot.environments && savedSnapshot.environments[envName]) {
                    savedSnapshot.environments[envName].privateKeyPath = data.privateKeyPath;
                }
                if (!appState.oauth2StatusByEnv) appState.oauth2StatusByEnv = {};
                appState.oauth2StatusByEnv[envName] = data.status;

                renderEnvEditor();
                showInlineResult("oauth2ActionResult", "✓ " + data.message, "ok", true);
            } catch (err) {
                showInlineResult(
                    "oauth2ActionResult",
                    "✗ Failed to save private key: " + err.message,
                    "err",
                    true
                );
            }
        }

        let oauth2AuthPollTimer = null;

        async function authorizeEnvironmentInBrowser() {
            if (!selectedEnvName || !appState.environments[selectedEnvName]) return;
            const envName = selectedEnvName;
            const env = appState.environments[envName];
            const startedAt = Date.now();

            try {
                const res = await fetch("/api/oauth2/start-browser-auth?token=" + encodeURIComponent(SESSION_TOKEN), {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        environment: envName,
                        config: env
                    })
                });
                const data = await res.json();
                if (!res.ok || !data.success) {
                    throw new Error(data.error || ("HTTP " + res.status));
                }

                window.open(data.authorizeUrl, "_blank", "noopener");
                showInlineResult(
                    "oauth2ActionResult",
                    "Opened NetSuite OAuth 2.0 sign-in page in a new browser tab. Complete sign-in and click Allow in NetSuite—this page will update automatically.",
                    "ok",
                    true
                );

                if (oauth2AuthPollTimer) {
                    clearInterval(oauth2AuthPollTimer);
                }
                oauth2AuthPollTimer = setInterval(async () => {
                    if (Date.now() - startedAt > 180000) {
                        clearInterval(oauth2AuthPollTimer);
                        oauth2AuthPollTimer = null;
                        return;
                    }
                    try {
                        const stRes = await fetch("/api/oauth2/status?token=" + encodeURIComponent(SESSION_TOKEN) + "&env=" + encodeURIComponent(envName));
                        if (!stRes.ok) return;
                        const stData = await stRes.json();
                        if (stData.success && stData.status) {
                            const ts = stData.status.authCodeTokenStatus || stData.status.tokenStatus;
                            if (ts && ts.updatedAt && ts.updatedAt >= startedAt && (ts.hasAccessToken || ts.hasRefreshToken)) {
                                clearInterval(oauth2AuthPollTimer);
                                oauth2AuthPollTimer = null;
                                if (!appState.oauth2StatusByEnv) appState.oauth2StatusByEnv = {};
                                appState.oauth2StatusByEnv[envName] = stData.status;
                                if (selectedEnvName === envName) {
                                    renderEnvEditor();
                                    void ensureRestletVersionChecked(envName);
                                }
                                showBanner(
                                    "<strong>OAuth 2.0 Authorization Complete!</strong> Environment '" + escapeHtml(envName) + "' is now connected to NetSuite.",
                                    "success"
                                );
                            }
                        }
                    } catch {
                        // ignore poll errors
                    }
                }, 2000);
            } catch (err) {
                showInlineResult(
                    "oauth2ActionResult",
                    "✗ Could not start browser authorization: " + err.message,
                    "err",
                    true
                );
            }
        }

        async function revokeEnvironmentTokens() {
            if (!selectedEnvName) return;
            const envName = selectedEnvName;
            if (!confirm("Clear stored OAuth 2.0 tokens for '" + envName + "'?")) return;

            try {
                const res = await fetch("/api/oauth2/revoke?token=" + encodeURIComponent(SESSION_TOKEN) + "&env=" + encodeURIComponent(envName), {
                    method: "POST"
                });
                const data = await res.json();
                if (!res.ok || !data.success) {
                    throw new Error(data.error || ("HTTP " + res.status));
                }
                if (!appState.oauth2StatusByEnv) appState.oauth2StatusByEnv = {};
                appState.oauth2StatusByEnv[envName] = data.status;
                renderEnvEditor();
                showInlineResult("oauth2ActionResult", "✓ " + data.message, "ok", true);
            } catch (err) {
                showInlineResult("oauth2ActionResult", "✗ " + err.message, "err", true);
            }
        }

        async function testCurrentEnvironmentConnection() {
            if (!selectedEnvName || !appState.environments[selectedEnvName]) return;
            const envName = selectedEnvName;
            const env = appState.environments[envName];
            const btn = document.getElementById("testConnBtn");

            btn.disabled = true;
            btn.textContent = "Testing Connection...";
            hideInlineResult("testConnResult");

            try {
                const res = await fetch("/api/test-connection?token=" + encodeURIComponent(SESSION_TOKEN), {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ environment: envName, config: env })
                });
                const data = await res.json();
                if (data.restletVersion) {
                    envRestletVersionCache[envName] = {
                        checking: false,
                        checked: Boolean(data.restletVersion.checked),
                        upToDate: Boolean(data.restletVersion.upToDate),
                        outdated: Boolean(data.restletVersion.outdated),
                        deployedVersion: data.restletVersion.deployedVersion ?? null,
                        expectedVersion: data.restletVersion.expectedVersion || appState.expectedRestletVersion || 1,
                        reason: data.restletVersion.reason,
                        error: data.restletVersion.error
                    };
                    if (selectedEnvName === envName) {
                        updateRestletVersionBanner();
                    }
                }
                if (data.status) {
                    if (!appState.oauth2StatusByEnv) appState.oauth2StatusByEnv = {};
                    appState.oauth2StatusByEnv[envName] = data.status;
                    renderEnvEditor();
                }
                if (data.success) {
                    showInlineResult("testConnResult", "✓ " + data.message, "ok", true);
                } else {
                    showInlineResult("testConnResult", "✗ " + (data.error || "Connection test failed."), "err", true);
                }
            } catch (err) {
                showInlineResult("testConnResult", "✗ Request failed: " + err.message, "err", true);
            } finally {
                const currentBtn = document.getElementById("testConnBtn");
                if (currentBtn) {
                    currentBtn.disabled = false;
                    currentBtn.textContent = "Test Connection";
                }
            }
        }

        // Helpers for nested config.json paths
        function getNestedConfigValue(obj, pathArr) {
            let cur = obj;
            for (const segment of pathArr) {
                if (!cur || typeof cur !== "object") return undefined;
                cur = cur[segment];
            }
            return cur;
        }

        function setNestedConfigValue(obj, pathArr, key, value) {
            let cur = obj;
            for (const segment of pathArr) {
                if (!cur[segment] || typeof cur[segment] !== "object" || Array.isArray(cur[segment])) {
                    cur[segment] = {};
                }
                cur = cur[segment];
            }
            if (value === undefined) {
                delete cur[key];
            } else {
                cur[key] = value;
            }
        }

        function renderGlobalTab() {
            const subTabsEl = document.getElementById("globalSubTabs");
            const containerEl = document.getElementById("globalSectionsContainer");
            subTabsEl.innerHTML = "";
            containerEl.innerHTML = "";

            const sections = appState.schema.globalSections || [];
            if (sections.length === 0) return;

            if (!selectedGlobalSectionId) {
                selectedGlobalSectionId = sections[0].id;
            }

            sections.forEach(sec => {
                const sectionObj = getNestedConfigValue(appState.appConfig, sec.configPath) || {};
                const overrideCount = sec.fields.filter(f => sectionObj[f.key] !== undefined).length;

                const btn = document.createElement("button");
                btn.className = "sub-tab-btn" + (sec.id === selectedGlobalSectionId ? " active" : "");
                btn.textContent = sec.title + (overrideCount > 0 ? \` (\${overrideCount} customized)\` : "");
                btn.onclick = () => {
                    selectedGlobalSectionId = sec.id;
                    renderGlobalTab();
                };
                subTabsEl.appendChild(btn);
            });

            const activeSec = sections.find(s => s.id === selectedGlobalSectionId) || sections[0];
            const sectionData = getNestedConfigValue(appState.appConfig, activeSec.configPath) || {};

            let fieldsHtml = "";
            const isAutoSyncEnabled =
                activeSec.id === "project" &&
                (sectionData["autoSyncCustomSchemaToSqlite"] === true ||
                    sectionData["autoSyncCustomSchemaToSqlite"] === "true");

            activeSec.fields.forEach(field => {
                const hasOverride = sectionData[field.key] !== undefined;
                const rawVal = hasOverride ? sectionData[field.key] : field.defaultValue;
                const displayVal = rawVal === null || rawVal === undefined ? "" : String(rawVal);

                const isFieldDisabled =
                    activeSec.id === "project" &&
                    field.key === "autoRebuildVectorDbOnSchemaSync" &&
                    !isAutoSyncEnabled;

                let controlHtml = "";
                if (field.type === "select" && Array.isArray(field.options)) {
                    const effectiveVal = isFieldDisabled ? "false" : rawVal;
                    const optionsHtml = field.options.map(opt => {
                        const isSelected = String(effectiveVal) === String(opt.value);
                        return \`<option value="\${escapeHtml(opt.value)}" \${isSelected ? "selected" : ""}>\${escapeHtml(opt.label)}</option>\`;
                    }).join("");
                    controlHtml = \`
                        <select
                            \${isFieldDisabled ? "disabled title='Enable Auto-Sync Custom Schema to SQLite first'" : ""}
                            style="\${isFieldDisabled ? "opacity:0.5; cursor:not-allowed;" : ""}"
                            onchange="updateGlobalField('\${activeSec.id}', '\${field.key}', this.value)"
                        >
                            \${optionsHtml}
                        </select>
                    \`;
                } else {
                    controlHtml = \`
                        <input
                            type="text"
                            value="\${escapeHtml(displayVal)}"
                            placeholder="\${escapeHtml(field.placeholder || '')}"
                            oninput="updateGlobalField('\${activeSec.id}', '\${field.key}', this.value)"
                        />
                    \`;
                }

                fieldsHtml += \`
                    <div class="form-field">
                        <label>
                            <span>
                                <code>\${escapeHtml(field.label)}</code>
                                \${hasOverride ? '<span class="badge badge-override" style="margin-left:6px;">Customized</span>' : ''}
                            </span>
                            \${hasOverride ? \`<button type="button" class="reset-link" onclick="resetGlobalField('\${activeSec.id}', '\${field.key}')">Reset to default</button>\` : ''}
                        </label>
                        \${controlHtml}
                        <div class="help-text">
                            Default: <code>\${field.defaultValue === null ? "null" : escapeHtml(field.defaultValue ?? "auto")}</code>
                            \${field.helpText ? " — " + escapeHtml(field.helpText) : ""}
                        </div>
                    </div>
                \`;
            });

            containerEl.innerHTML = \`
                <div class="card">
                    <div class="card-header">
                        <div>
                            <h3>\${escapeHtml(activeSec.title)}</h3>
                            <p>\${escapeHtml(activeSec.description)}</p>
                        </div>
                        <button class="btn btn-sm" onclick="resetAllSectionFields('\${activeSec.id}')">Reset Section to Defaults</button>
                    </div>
                    <div class="form-grid">
                        \${fieldsHtml}
                    </div>
                </div>
            \`;
        }

        function updateGlobalField(sectionId, fieldKey, rawValue) {
            const sec = appState.schema.globalSections.find(s => s.id === sectionId);
            if (!sec) return;
            const field = sec.fields.find(f => f.key === fieldKey);
            if (!field) return;

            let normalizedValue = rawValue;

            if (sec.id === "project" && (fieldKey === "buildBeforeUpload" || fieldKey === "saveObjectsToProject")) {
                if (rawValue === "true") normalizedValue = true;
                else if (rawValue === "false") normalizedValue = false;
                else normalizedValue = "auto";
            } else if (
                sec.id === "project" &&
                (fieldKey === "autoSyncCustomSchemaToSqlite" || fieldKey === "autoRebuildVectorDbOnSchemaSync")
            ) {
                normalizedValue = rawValue === "true" || rawValue === true;
                if (fieldKey === "autoSyncCustomSchemaToSqlite" && normalizedValue === false) {
                    setNestedConfigValue(appState.appConfig, sec.configPath, "autoRebuildVectorDbOnSchemaSync", undefined);
                }
            } else if (field.type === "nullable_text" && rawValue.trim() === "") {
                normalizedValue = null;
            } else if (field.type === "text" && rawValue.trim() === "" && field.defaultValue === undefined) {
                setNestedConfigValue(appState.appConfig, sec.configPath, fieldKey, undefined);
                markDirty(true);
                return;
            }

            const isDefaultMatch =
                normalizedValue === field.defaultValue ||
                (typeof normalizedValue === "boolean" && String(normalizedValue) === String(field.defaultValue));

            if (isDefaultMatch) {
                setNestedConfigValue(appState.appConfig, sec.configPath, fieldKey, undefined);
            } else {
                setNestedConfigValue(appState.appConfig, sec.configPath, fieldKey, normalizedValue);
            }

            markDirty(true);
            if (field.type === "select") {
                renderGlobalTab();
            }
        }

        function resetGlobalField(sectionId, fieldKey) {
            const sec = appState.schema.globalSections.find(s => s.id === sectionId);
            if (!sec) return;
            setNestedConfigValue(appState.appConfig, sec.configPath, fieldKey, undefined);
            if (sec.id === "project" && fieldKey === "autoSyncCustomSchemaToSqlite") {
                setNestedConfigValue(appState.appConfig, sec.configPath, "autoRebuildVectorDbOnSchemaSync", undefined);
            }
            markDirty(true);
            renderGlobalTab();
        }

        function resetAllSectionFields(sectionId) {
            const sec = appState.schema.globalSections.find(s => s.id === sectionId);
            if (!sec) return;
            sec.fields.forEach(f => {
                setNestedConfigValue(appState.appConfig, sec.configPath, f.key, undefined);
            });
            markDirty(true);
            renderGlobalTab();
        }

        async function saveAllSettings() {
            const saveBtn = document.getElementById("saveBtn");
            saveBtn.disabled = true;
            saveBtn.textContent = "Saving...";
            hideBanner();

            try {
                const payload = {
                    activeEnvironment: appState.activeEnvironment,
                    activeProfile: appState.activeProfile || DEFAULT_PROFILE_NAME,
                    lastProfileByEnvironment: appState.lastProfileByEnvironment || {},
                    environments: appState.environments,
                    appConfig: appState.appConfig,
                    renamedEnvironments: pendingRenames
                };

                const res = await fetch("/api/settings?token=" + encodeURIComponent(SESSION_TOKEN), {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload)
                });

                const data = await res.json();
                if (!res.ok || !data.success) {
                    throw new Error(data.error || ("HTTP " + res.status));
                }

                if (data.configVersion) {
                    lastConfigVersion = data.configVersion;
                }
                if (data.lastProfileByEnvironment) {
                    appState.lastProfileByEnvironment = data.lastProfileByEnvironment;
                }
                pendingRenames = [];
                takeSavedSnapshot();
                markDirty(false);
                renderEnvSidebar();
                renderEnvEditor();
                if (selectedEnvName) {
                    void refreshDbStatus(selectedEnvName);
                    void ensureRestletVersionChecked(selectedEnvName);
                }
                showBanner(
                    "<strong>Settings saved to " + escapeHtml(appState.configDir) + "!</strong> " +
                    "The MCP server has notified your AI client that available tools may have changed. " +
                    "<em>Note: If your client/harness does not immediately reflect added or removed tools, toggle the NetSuite MCP server off and on again.</em>",
                    "success"
                );
            } catch (err) {
                showBanner("Failed to save settings: " + escapeHtml(err.message), "error");
            } finally {
                saveBtn.disabled = false;
                saveBtn.textContent = "Save Changes";
            }
        }

        window.addEventListener("beforeunload", (e) => {
            if (isDirty) {
                e.preventDefault();
                e.returnValue = "";
            }
        });

        let lastServerPid = null;
        let eventSource = null;

        function handleIncomingConfigUpdate(data) {
            if (!data || !data.configVersion) return;
            if (lastConfigVersion && data.configVersion === lastConfigVersion) {
                return;
            }
            lastConfigVersion = data.configVersion;

            if (!isDirty) {
                void loadSettings(true);
            } else {
                let changed = false;
                if (data.activeEnvironment !== undefined && data.activeEnvironment !== appState.activeEnvironment) {
                    appState.activeEnvironment = data.activeEnvironment;
                    changed = true;
                }
                if (data.activeProfile !== undefined && data.activeProfile !== appState.activeProfile) {
                    appState.activeProfile = data.activeProfile;
                    changed = true;
                }
                if (data.lastProfileByEnvironment && typeof data.lastProfileByEnvironment === "object") {
                    appState.lastProfileByEnvironment = data.lastProfileByEnvironment;
                    changed = true;
                }
                if (changed) {
                    renderEnvSidebar();
                    renderEnvEditor();
                }
            }
        }

        function connectServerEvents() {
            if (eventSource) {
                try {
                    eventSource.close();
                } catch {}
            }
            try {
                eventSource = new EventSource("/api/events?token=" + encodeURIComponent(SESSION_TOKEN));
                eventSource.onmessage = (evt) => {
                    try {
                        const data = JSON.parse(evt.data);
                        const pill = document.getElementById("connPill");
                        const text = document.getElementById("connPillText");
                        if (pill && text) {
                            pill.classList.remove("offline");
                            text.textContent = "Connected";
                        }
                        if (data.pid) {
                            if (lastServerPid !== null && data.pid !== lastServerPid && !isDirty) {
                                lastServerPid = data.pid;
                                void loadSettings(true);
                                return;
                            }
                            lastServerPid = data.pid;
                        }
                        if (data.type === "oauth2-updated") {
                            if (data.environment) {
                                void refreshOAuth2Status(data.environment);
                            } else if (selectedEnvName) {
                                void refreshOAuth2Status(selectedEnvName);
                            }
                            if (data.success && data.environment) {
                                showBanner(
                                    "<strong>OAuth 2.0 Authorization Complete!</strong> Environment '" + escapeHtml(data.environment) + "' is now connected to NetSuite.",
                                    "success"
                                );
                            } else if (data.success === false && data.error) {
                                showBanner("OAuth 2.0 authorization failed: " + escapeHtml(data.error), "error");
                            }
                        }
                        if (data.type === "config-changed" || data.type === "connected") {
                            handleIncomingConfigUpdate(data);
                        }
                    } catch {}
                };
                eventSource.onerror = () => {
                    const pill = document.getElementById("connPill");
                    const text = document.getElementById("connPillText");
                    if (pill && text) {
                        pill.classList.add("offline");
                        text.textContent = "Server Offline (waiting for MCP...)";
                    }
                };
            } catch {}
        }

        async function checkServerHeartbeat() {
            const pill = document.getElementById("connPill");
            const text = document.getElementById("connPillText");
            try {
                const res = await fetch("/api/ping?token=" + encodeURIComponent(SESSION_TOKEN));
                if (!res.ok) throw new Error("HTTP " + res.status);
                const data = await res.json();
                if (pill && text) {
                    pill.classList.remove("offline");
                    text.textContent = "Connected";
                }
                if (lastServerPid !== null && data.pid && data.pid !== lastServerPid && !isDirty) {
                    lastServerPid = data.pid;
                    void loadSettings(true);
                    return;
                } else if (data.pid) {
                    lastServerPid = data.pid;
                }
                handleIncomingConfigUpdate(data);
            } catch {
                if (pill && text) {
                    pill.classList.add("offline");
                    text.textContent = "Server Offline (waiting for MCP...)";
                }
            }
        }

        window.addEventListener("message", (evt) => {
            if (evt.data && evt.data.type === "netsuite-mcp-oauth2-complete") {
                const envName = evt.data.environment || selectedEnvName;
                if (envName) {
                    void refreshOAuth2Status(envName);
                }
            }
        });

        connectServerEvents();
        setInterval(checkServerHeartbeat, 10000);
        void checkServerHeartbeat();

        loadSettings();
    </script>
</body>
</html>`;
};
