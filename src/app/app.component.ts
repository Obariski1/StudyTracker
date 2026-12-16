import { Component, inject, ElementRef, HostListener, ViewChild, AfterViewInit, OnInit, OnDestroy } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive, Router } from '@angular/router';
import { AuthService } from './services/auth.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    @if (authService.currentUser()) {
      <!-- Previous header markup, kept for reverting the visual redesign:
      <nav [class.hidden]="!showNav">
        <div class="logo">Philine's <span>Lern Tracker</span></div>
        <div class="nav-right">
          <a class="nav-btn" routerLink="/main" routerLinkActive="active">⏱ Hauptseite</a>
          <a class="nav-btn" routerLink="/calendar" routerLinkActive="active">📅 Kalender</a>
          <a class="nav-btn" routerLink="/topics" routerLinkActive="active">📚 Themen</a>
          <button class="logout-btn" (click)="logout()">🚪 Logout</button>
        </div>
      </nav>
      -->
      <nav class="workspace-nav" [class.hidden]="!showNav" aria-label="Hauptnavigation">
        <div class="workspace-brand">
          <div class="brand-mark" aria-hidden="true">P<span>.</span></div>
          <div class="brand-name">Philine's <span>Lern Tracker</span></div>
        </div>
        <div class="nav-right">
          <span class="nav-section-label">ARBEITSBEREICH</span>
          <a class="nav-btn" routerLink="/main" routerLinkActive="active">Übersicht</a>
          <a class="nav-btn" routerLink="/calendar" routerLinkActive="active">Kalender</a>
          <a class="nav-btn" routerLink="/topics" routerLinkActive="active">Themen</a>
          <button class="logout-btn" (click)="logout()">Abmelden</button>
        </div>
      </nav>
    }
    <main #scrollContainer (scroll)="onScroll($event)" [class.has-nav]="authService.currentUser()">
      <router-outlet />
    </main>
  `,
  styles: [`
    :host {
      display: flex;
      flex-direction: column;
      height: 100vh;
    }

    nav {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 20px;
      border-bottom: 2px solid #f0f0f0;
      gap: 20px;
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      background: var(--bg);
      z-index: 100;
      transform: translateY(0);
      transition: transform 0.3s ease;
    }

    nav.hidden {
      transform: translateY(-250%);
    }

    @media (max-width: 418px) and (min-height: 838px) {
      nav.hidden {
        transform: translateY(-300%);
      }
    }

    @media (max-width: 832px) and (min-height: 838px) {
      nav.hidden {
        transform: translateY(-300%);
      }

      nav {
        flex-direction: column;
        align-items: stretch;
        padding: 12px 16px;
        gap: 12px;
      }

      .logo {
        text-align: center;
        font-size: 18px;
      }

      .nav-right {
        display: flex;
        width: 100%;
        margin-left: 0;
        justify-content: center;
        flex-wrap: wrap;
        gap: 8px;
      }

      .nav-btn,
      .logout-btn {
        flex: 1;
        min-width: 120px;
        padding: 8px 12px;
        font-size: 12px;
        text-align: center;
      }

      main {
        padding-top: 92px;
      }
    }

    .logo {
      font-size: 20px;
      font-weight: bold;
      color: #333;
      white-space: nowrap;
    }

    .logo span {
      color: #f472b6;
    }

    .nav-right {
      display: flex;
      gap: 10px;
      margin-left: auto;
      align-items: center;
    }

    .nav-btn {
      padding: 8px 16px;
      border-radius: 5px;
      text-decoration: none;
      color: #666;
      font-weight: 500;
      transition: all 0.3s;
      font-size: 14px;
    }

    .nav-btn:hover {
      background: #f0f0f0;
      color: #333;
    }

    .nav-btn.active {
      background: linear-gradient(135deg, #f472b6 0%, #ec4899 100%);
      color: white;
    }

    .logout-btn {
      padding: 8px 16px;
      background: #f472b6;
      color: white;
      border: none;
      border-radius: 5px;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.3s;
      font-size: 14px;
      white-space: nowrap;
    }

    .logout-btn:hover {
      background: #ec4899;
      transform: translateY(-2px);
    }

    .top-sentinel {
      height: 1px;
      width: 100%;
      pointer-events: none;
    }

    main {
      flex: 1;
      overflow-y: auto;
      padding-top: 60px;
    }

    /* Header redesign: remove this block to restore the previous styling. */
    nav {
      height: 64px;
      padding: 0 32px;
      gap: 24px;
      border-bottom: 1px solid #e9e4e8;
      background: #fff;
      box-shadow: 0 3px 14px rgba(50, 35, 45, 0.04);
    }

    .logo {
      display: flex;
      align-items: center;
      gap: 10px;
      color: #242025;
      font-size: 18px;
      font-weight: 800;
      letter-spacing: 0;
    }

    .logo::before {
      content: '';
      width: 4px;
      height: 26px;
      flex: 0 0 4px;
      border-radius: 2px;
      background: var(--accent);
    }

    .logo span { color: #c83c84; }

    .nav-right {
      gap: 4px;
      flex-wrap: nowrap;
    }

    .nav-btn,
    .logout-btn {
      min-height: 38px;
      padding: 9px 14px;
      border: 1px solid transparent;
      border-radius: 6px;
      font-family: inherit;
      font-size: 13px;
      font-weight: 700;
      line-height: 18px;
      white-space: nowrap;
      transition: background-color 0.2s, color 0.2s, border-color 0.2s;
    }

    .nav-btn { color: #615961; }
    .nav-btn:hover { background: #f8f4f6; color: #242025; }
    .nav-btn.active {
      color: #a82668;
      background: #fcebf4;
      border-color: #f7d8e8;
    }

    .logout-btn {
      margin-left: 12px;
      color: #615961;
      background: #fff;
      border-color: #e6dfe3;
    }

    .logout-btn:hover {
      color: #a82668;
      background: #fcebf4;
      border-color: #f1c4db;
      transform: none;
    }

    .nav-btn:focus-visible,
    .logout-btn:focus-visible {
      outline: 2px solid #b82e77;
      outline-offset: 2px;
    }

    @media (max-width: 850px) {
      nav {
        height: auto;
        flex-direction: column;
        align-items: stretch;
        padding: 10px 16px;
        gap: 8px;
      }

      .logo { font-size: 16px; text-align: left; }
      .logo::before { height: 20px; }
      .nav-right {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        width: 100%;
        gap: 4px;
        margin: 0;
      }

      .nav-btn, .logout-btn { min-width: 0; padding: 9px 4px; text-align: center; }
      .logout-btn { margin-left: 0; }
      main { padding-top: 88px; }
    }

    @media (max-width: 640px) {
      nav { padding: 12px 16px; gap: 10px; }
      .nav-right { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      main { padding-top: 136px; }
    }

    .workspace-nav {
      width: 218px;
      height: 100vh;
      right: auto;
      bottom: 0;
      display: flex;
      flex-direction: column;
      align-items: stretch;
      justify-content: flex-start;
      padding: 28px 16px 20px;
      gap: 0;
      background: #fcebf3;
      border: 0;
      border-right: 1px solid #f1d2e1;
      box-shadow: none;
    }
    .workspace-nav.hidden { transform: translateX(-100%); }
    .workspace-brand { display: flex; align-items: center; gap: 11px; padding: 0 7px 38px; }
    .brand-mark { color: #a92f6d; font-size: 34px; font-weight: 800; line-height: 1; }
    .brand-mark span { color: #e75da3; }
    .brand-name { color: #652746; font-size: 13px; font-weight: 800; line-height: 1.3; }
    .brand-name span { display: block; color: #88536e; font-size: 11px; font-weight: 600; }
    .workspace-nav .nav-right { display: flex; flex-direction: column; align-items: stretch; width: 100%; margin: 0; gap: 5px; }
    .nav-section-label { padding: 0 10px 10px; color: #88536e; font: 10px 'DM Mono', monospace; }
    .workspace-nav .nav-btn, .workspace-nav .logout-btn {
      display: flex; align-items: center; gap: 13px; width: 100%; min-height: 44px;
      padding: 10px; margin: 0; border: 0; border-radius: 4px; background: transparent;
      color: #70415b; text-align: left; font-size: 13px; font-weight: 600;
    }
    .workspace-nav .nav-btn:hover, .workspace-nav .logout-btn:hover { background: #f8d9e8; color: #852757; }
    .workspace-nav .nav-btn.active { color: #852757; background: #f6d2e4; box-shadow: inset 3px 0 #d7468c; }
    .workspace-nav .logout-btn { margin-top: 18px; border-top: 1px solid #e8c1d5; border-radius: 0; }
    main.has-nav { margin-left: 218px; padding-top: 0; }
    main:not(.has-nav) { padding-top: 0; }

    @media (max-width: 850px) {
      .workspace-nav { width: 100%; height: auto; right: 0; bottom: auto; padding: 12px 16px; }
      .workspace-nav.hidden { transform: translateY(-100%); }
      .workspace-brand { padding: 0 0 10px; }
      .brand-mark { font-size: 25px; }
      .brand-name span { display: inline; margin-left: 3px; }
      .workspace-nav .nav-right { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; }
      .workspace-nav .nav-btn, .workspace-nav .logout-btn { min-height: 38px; justify-content: center; padding: 8px 4px; gap: 5px; font-size: 11px; }
      .workspace-nav .logout-btn { margin: 0; border: 0; }
      .nav-section-label { display: none; }
      main.has-nav { margin-left: 0; padding-top: 92px; }
    }
  `]
})
export class AppComponent implements OnInit {
  authService = inject(AuthService);
  private router = inject(Router);

  @ViewChild('scrollContainer', { static: true }) private scrollContainer!: ElementRef<HTMLElement>;

  showNav = true;
  private lastScrollTop = 0;

  ngOnInit() {
    // Show nav initially
    this.showNav = true;
  }

  @HostListener('window:scroll')
  onWindowScroll() {
    this.updateNavVisibility(this.getScrollTop());
  }

  onScroll(event: Event) {
    const target = event.target as HTMLElement;
    this.updateNavVisibility(target.scrollTop);
  }

  private getScrollTop(): number {
    // Prefer the container scroll first (mobile/small screens)
    const containerScroll = this.scrollContainer?.nativeElement?.scrollTop ?? 0;
    if (containerScroll > 0) {
      return containerScroll;
    }
    
    // Fall back to window scroll (desktop)
    const windowScroll = window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0;
    return windowScroll;
  }

  private updateNavVisibility(scrollTop: number) {
    // Always show nav at the very top (0-5px)
    if (scrollTop <= 5) {
      this.showNav = true;
      this.lastScrollTop = scrollTop;
      return;
    }

    // Hide on any downward scroll, show on upward scroll
    const delta = scrollTop - this.lastScrollTop;
    if (delta > 0) {
      // scrolling down - hide immediately
      this.showNav = false;
    } else if (delta < 0) {
      // scrolling up - show immediately
      this.showNav = true;
    }

    this.lastScrollTop = scrollTop;
  }

  async logout() {
    if (confirm('Are you sure you want to logout?')) {
      await this.authService.signOut();
      this.router.navigate(['/login']);
    }
  }
}

