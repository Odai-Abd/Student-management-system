import React, { useEffect, useState } from "react";
import {
  FaBars,
  FaCalendarAlt,
  FaChevronDown,
  FaGlobe,
  FaGraduationCap,
  FaSignOutAlt,
  FaTimes,
} from "react-icons/fa";
import "./AppShell.css";
import AgentChatPanel from "./AgentChat/AgentChatPanel";

function AppShell({
  userRole,
  title,
  description,
  roleLabel,
  userName,
  navGroups = [],
  activeKey,
  onNavigate,
  onLogout,
  children,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expandedItems, setExpandedItems] = useState({});

  useEffect(() => {
    const activeParent = navGroups
      .flatMap((group) => group.items)
      .find((item) => item.children?.some((child) => child.key === activeKey));
    if (activeParent) {
      setExpandedItems((current) =>
        current[activeParent.key]
          ? current
          : { ...current, [activeParent.key]: true }
      );
    }
  }, [activeKey, navGroups]);

  const activeIcon = (() => {
    for (const group of navGroups) {
      for (const item of group.items) {
        if (item.key === activeKey && item.icon) return item.icon;
        if (Array.isArray(item.children)) {
          const child = item.children.find((c) => c.key === activeKey);
          if (child) return child.icon || item.icon || null;
        }
      }
    }
    return null;
  })();

  const ActiveIcon = activeIcon || FaGraduationCap;

  const initials = String(userName || roleLabel || "OD")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join("")
    .toUpperCase();

  const todayFormatted = new Intl.DateTimeFormat("ar-EG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  const navigate = (key) => {
    onNavigate(key);
    setMobileOpen(false);
  };

  const toggleItem = (key) => {
    setExpandedItems((current) => ({ ...current, [key]: !current[key] }));
  };

  return (
    <div className="od-app-shell" dir="rtl">
      <aside
        className={`od-sidebar ${mobileOpen ? "is-open" : ""}`}
        aria-label="القائمة الجانبية"
      >
        <div className="od-brand">
          <button
            className="od-sidebar-close"
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="إغلاق القائمة"
          >
            <FaTimes />
          </button>
          <div className="od-brand-mark" aria-hidden="true">
            <FaGraduationCap />
          </div>
          <div className="od-brand-text">
            <strong>OD-university</strong>
            <span>نظام الإدارة الأكاديمية</span>
          </div>
        </div>

        <nav className="od-nav" aria-label="التنقل الرئيسي">
          {navGroups.map((group) => (
            <div className="od-nav-group" key={group.label}>
              <div className="od-nav-label">{group.label}</div>
              {group.items.map((item) => {
                const hasChildren =
                  Array.isArray(item.children) && item.children.length > 0;
                const isExpanded = Boolean(expandedItems[item.key]);
                const hasActiveChild =
                  hasChildren &&
                  item.children.some((child) => child.key === activeKey);
                const isActive = activeKey === item.key || hasActiveChild;

                return (
                  <React.Fragment key={item.key}>
                    <button
                      type="button"
                      className={`od-nav-item ${isActive ? "active" : ""}`}
                      onClick={() =>
                        hasChildren ? toggleItem(item.key) : navigate(item.key)
                      }
                      aria-expanded={hasChildren ? isExpanded : undefined}
                      aria-controls={
                        hasChildren ? `od-submenu-${item.key}` : undefined
                      }
                    >
                      {item.icon && (
                        <item.icon className="od-nav-icon" aria-hidden="true" />
                      )}
                      <span className="od-nav-item-text">{item.label}</span>
                      {hasChildren && (
                        <FaChevronDown
                          className={`od-nav-chevron ${
                            isExpanded ? "is-expanded" : ""
                          }`}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                    {hasChildren && isExpanded && (
                      <div
                        className="od-nav-submenu"
                        id={`od-submenu-${item.key}`}
                      >
                        {item.children.map((child) => (
                          <button
                            type="button"
                            key={child.key}
                            className={`od-nav-subitem ${
                              activeKey === child.key ? "active" : ""
                            }`}
                            onClick={() => navigate(child.key)}
                          >
                            {child.icon && (
                              <child.icon
                                className="od-nav-icon"
                                aria-hidden="true"
                              />
                            )}
                            <span>{child.label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="od-sidebar-footer">
          <button type="button" className="od-logout" onClick={onLogout}>
            <FaSignOutAlt aria-hidden="true" />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </aside>

      {mobileOpen && (
        <button
          className="od-overlay"
          type="button"
          aria-label="إغلاق القائمة"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <main
        className="od-main"
        style={{
          backgroundImage: `url(${process.env.PUBLIC_URL || ""}/bg.jpeg)`,
        }}
      >
        <header className="od-topbar">
          <div className="od-topbar-title">
            <button
              className="od-menu-button"
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="فتح القائمة"
            >
              <FaBars />
            </button>
            <div className="od-topbar-icon" aria-hidden="true">
              <ActiveIcon />
            </div>
            <div className="od-topbar-heading">
              <h1>{title}</h1>
              {description && <p>{description}</p>}
            </div>
          </div>

          <div className="od-topbar-actions">
            <div className="od-pill-badge od-date-badge" title="تاريخ اليوم">
              <FaCalendarAlt aria-hidden="true" />
              <span>{todayFormatted}</span>
            </div>
            <div className="od-pill-badge od-lang-badge" title="لغة الواجهة">
              <FaGlobe aria-hidden="true" />
              <span>العربية</span>
            </div>
            <div className="od-user-card">
              <div className="od-avatar" aria-hidden="true">
                {initials}
              </div>
              <div className="od-user-meta">
                <strong>{userName || "مستخدم OD"}</strong>
                <span>{roleLabel}</span>
              </div>
            </div>
          </div>
        </header>

        <div className="od-content">{children}</div>
      </main>

      <AgentChatPanel role={userRole} />
    </div>
  );
}

export default AppShell;
