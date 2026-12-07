import { DOCUMENT } from '@angular/common';
import { Inject, Injectable } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { filter } from 'rxjs/operators';

export type HrmTheme = 'light' | 'dark';

/**
 * Presentation-only service: keeps the light/dark theme preference and applies
 * it to the document. The preference is stored in localStorage (same mechanism
 * the app already uses for the language preference).
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly storageKey = 'hrm-theme';
  private readonly themeSubject = new BehaviorSubject<HrmTheme>(this.readStoredTheme());
  /** Emits the user's preferred theme. */
  readonly theme$ = this.themeSubject.asObservable();
  private lightOnlyRoute = false;

  constructor(@Inject(DOCUMENT) private document: Document, private router: Router) {
    this.lightOnlyRoute = this.isLightOnlyUrl(this.router.url);
    this.apply();
    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => {
        this.lightOnlyRoute = this.isLightOnlyUrl(event.urlAfterRedirects);
        this.apply();
      });
  }

  get theme(): HrmTheme {
    return this.themeSubject.value;
  }

  get isDark(): boolean {
    return this.theme === 'dark';
  }

  toggle(): void {
    this.setTheme(this.isDark ? 'light' : 'dark');
  }

  setTheme(theme: HrmTheme): void {
    try {
      localStorage.setItem(this.storageKey, theme);
    } catch {
      // Storage can be unavailable (private mode); the theme still applies for this session.
    }
    this.themeSubject.next(theme);
    this.apply();
  }

  private readStoredTheme(): HrmTheme {
    try {
      return localStorage.getItem(this.storageKey) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  }

  /** The public marketing page is designed for the light theme only. */
  private isLightOnlyUrl(url: string): boolean {
    const path = (url || '').split('?')[0];
    return path === '' || path === '/' || path.startsWith('/landing');
  }

  private apply(): void {
    const effective: HrmTheme = this.lightOnlyRoute ? 'light' : this.theme;
    const root = this.document.documentElement;
    root.setAttribute('data-theme', effective);
    root.setAttribute('data-bs-theme', effective);
    const themeColor = this.document.querySelector('meta[name="theme-color"]');
    themeColor?.setAttribute('content', effective === 'dark' ? '#13171d' : '#ffffff');
  }
}
