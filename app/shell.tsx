"use client";
import { useEffect, useRef, useState } from "react";
import { cities, forecastSource, type City, type Person } from "../lib/model";
import { useAir, Provider, views, type View } from "./workspace";
import { Icon, Modal, type IconName } from "./ui";
import { Overview } from "./overview";
import { Decision } from "./twin";
import { WhatIf, Detective, Ledger, Missions, Copilot } from "./tools";
const icons: Record<View, IconName> = {
  Overview: "overview",
  "Decision Twin": "network",
  "What-If Studio": "sliders",
  "Home Air Detective": "scan",
  "Impact Ledger": "receipt",
  "Community Missions": "users",
  "Air Copilot": "spark",
};
function Household() {
  const { home, setHome, setDialog, setNotice } = useAir();
  const [members, setMembers] = useState<Person[]>(
      structuredClone(home.members),
    ),
    [budget, setBudget] = useState(home.budget);
  function update(id: string, patch: Partial<Person>) {
    setMembers((ms) => ms.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }
  return (
    <Modal title="My household" onClose={() => setDialog(null)}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setHome((h) => ({
            ...h,
            members: members.map((m) => ({ ...m, name: m.name.trim() })),
            budget,
          }));
          setNotice("Household preferences saved.");
          setDialog(null);
        }}
      >
        <p className="muted">
          Profiles and commitments are saved on this device.
        </p>
        {members.map((m) => (
          <fieldset className="member-field" key={m.id}>
            <legend>{m.name || "New member"}</legend>
            <div className="form-grid">
              <label>
                Name
                <input
                  required
                  maxLength={32}
                  pattern=".*\S.*"
                  value={m.name}
                  onChange={(e) => update(m.id, { name: e.target.value })}
                />
              </label>
              <label>
                Profile
                <select
                  value={m.role}
                  onChange={(e) =>
                    update(m.id, {
                      role: e.target.value,
                      sensitive: [
                        "Child",
                        "Senior",
                        "Pregnant",
                        "Respiratory sensitivity",
                      ].includes(e.target.value),
                    })
                  }
                >
                  {[
                    "Adult",
                    "Child",
                    "Senior",
                    "Outdoor worker",
                    "Pregnant",
                    "Respiratory sensitivity",
                  ].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="check">
              <input
                type="checkbox"
                checked={m.sensitive}
                onChange={(e) => update(m.id, { sensitive: e.target.checked })}
              />
              Prioritize reducing outdoor exposure
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={m.transit}
                onChange={(e) => update(m.id, { transit: e.target.checked })}
              />
              Public transport is accessible
            </label>
          </fieldset>
        ))}
        <button
          type="button"
          className="secondary"
          disabled={members.length >= 10}
          onClick={() =>
            setMembers([
              ...members,
              {
                id: crypto.randomUUID(),
                name: "",
                role: "Adult",
                sensitive: false,
                transit: true,
              },
            ])
          }
        >
          <Icon name="plus" />
          Add member
        </button>
        <label className="spaced">
          Daily household travel budget (₹)
          <input
            type="number"
            min="0"
            max="100000"
            required
            value={budget}
            onChange={(e) => setBudget(+e.target.value)}
          />
        </label>
        <button className="primary">Save household</button>
      </form>
    </Modal>
  );
}
function DataDialog() {
  const { status, forecast, busy, refresh, sample, setDialog } = useAir();
  return (
    <Modal title="Forecast & data sources" onClose={() => setDialog(null)}>
      <div className="notice-box">
        <Icon name="info" />
        <div>
          <strong>{status}</strong>
          <p>
            {cities[forecast.city].name} · {forecast.day} · India Standard Time
          </p>
        </div>
      </div>
      <p>
        {forecast.source === "sample"
          ? "This is an illustrative day with a 9 AM reference reading."
          : forecast.source === "scenario"
            ? "This scenario adds a simulated pollution increase from noon through 5 PM."
            : "These values are modeled outdoor concentrations from CAMS via Open-Meteo."}
      </p>
      <p className="muted">
        Reference timestamp{" "}
        {new Date(forecast.fetched).toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
        })}{" "}
        IST. Live data is cached for 30 minutes. CAMS global resolution is
        approximately 45 km. Local street conditions may differ.
      </p>
      <p>
        <a href={forecastSource} target="_blank" rel="noreferrer">
          Open-Meteo & Copernicus CAMS
        </a>{" "}
        ·{" "}
        <a
          href="https://www.airnow.gov/aqi/aqi-basics/"
          target="_blank"
          rel="noreferrer"
        >
          US AQI scale
        </a>
      </p>
      <div className="actions">
        <button
          className="primary"
          disabled={busy}
          onClick={() => void refresh()}
        >
          <Icon name="refresh" />
          {busy ? "Fetching…" : "Load live forecast"}
        </button>
        <button className="secondary" onClick={sample}>
          Use sample day
        </button>
      </div>
    </Modal>
  );
}
function Shell() {
  const { home, view, nav, dialog, setDialog, cityChange, notice } = useAir(),
    [menu, setMenu] = useState(false);
  const menuToggle = useRef<HTMLButtonElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  function closeMenu() {
    setMenu(false);
    menuToggle.current?.focus();
  }
  useEffect(() => {
    if (!menu) return;
    sidebar.current
      ?.querySelector<HTMLButtonElement>('[aria-current="page"]')
      ?.focus();
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMenu();
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [menu]);
  function go(v: View) {
    if (menu) document.getElementById("main")?.focus();
    nav(v);
    setMenu(false);
  }
  const navItem = (v: View) => (
    <button
      key={v}
      className={"nav-item " + (view === v ? "selected" : "")}
      aria-current={view === v ? "page" : undefined}
      onClick={() => go(v)}
    >
      <Icon name={icons[v]} />
      {v}
    </button>
  );
  return (
    <div className="app">
      <a
        className="skip"
        href="#main"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("main")?.focus();
        }}
      >
        Skip to content
      </a>
      {menu && (
        <button
          className="scrim"
          aria-label="Close navigation"
          onClick={closeMenu}
        />
      )}
      <aside
        ref={sidebar}
        id="workspace-navigation"
        className={"sidebar " + (menu ? "open" : "")}
      >
        <button
          className="brand"
          onClick={() => go("Overview")}
          aria-label="AeroSaathi AI overview"
        >
          <span className="brand-mark">
            <Icon name="wind" size={27} />
          </span>
          <span>
            AeroSaathi <b>AI</b>
          </span>
        </button>
        <nav aria-label="Main navigation">
          <div className="nav-group">WORKSPACE</div>
          {views.slice(0, 4).map(navItem)}
          <div className="nav-group">IMPACT</div>
          {views.slice(4, 6).map(navItem)}
          <div className="nav-group">ASSISTANT</div>
          {navItem("Air Copilot")}
        </nav>
        <button
          className="household"
          onClick={() => {
            setMenu(false);
            setDialog("household");
          }}
        >
          <span className="avatar">
            <Icon name="users" size={19} />
          </span>
          <span>
            <strong>My household</strong>
            <small>{home.members.length} members</small>
          </span>
          <Icon name="settings" size={16} />
        </button>
      </aside>
      <div className="shell-main">
        <header className="topbar">
          <div className="breadcrumbs">
            <button
              className="iconbtn menu-toggle"
              ref={menuToggle}
              aria-controls="workspace-navigation"
              aria-label={menu ? "Hide navigation" : "Open navigation"}
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              <Icon name="menu" />
            </button>
            <Icon name="layers" size={16} />
            <span>Workspace</span>
            <i>/</i>
            <strong>{view}</strong>
          </div>
          <div className="header-right">
            <label className="city-select">
              <Icon name="pin" size={15} />
              <select
                aria-label="City"
                value={home.city}
                onChange={(e) => cityChange(e.target.value as City)}
              >
                {Object.entries(cities).map(([key, c]) => (
                  <option key={key} value={key}>
                    {c.name}
                  </option>
                ))}
              </select>
              <Icon name="chevron" size={13} />
            </label>
            <span className="header-divider" />
            <button
              className="header-avatar"
              aria-label="Manage household"
              onClick={() => setDialog("household")}
            >
              <Icon name="users" size={17} />
            </button>
          </div>
        </header>
        <main id="main" tabIndex={-1}>
          {view === "Overview" ? (
            <Overview />
          ) : view === "Decision Twin" ? (
            <Decision />
          ) : view === "What-If Studio" ? (
            <WhatIf />
          ) : view === "Home Air Detective" ? (
            <Detective />
          ) : view === "Impact Ledger" ? (
            <Ledger />
          ) : view === "Community Missions" ? (
            <Missions key={home.city + home.day} />
          ) : (
            <Copilot />
          )}
        </main>
      </div>
      {dialog === "data" && <DataDialog />}
      {dialog === "household" && <Household />}
      <div className={notice ? "toast" : "sr-only"} role="status">
        {notice}
      </div>
    </div>
  );
}
export default function App({ initialDay }: { initialDay: string }) {
  return (
    <Provider initialDay={initialDay}>
      <Shell />
    </Provider>
  );
}
