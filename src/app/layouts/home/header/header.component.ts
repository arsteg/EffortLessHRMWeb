import { Component, EventEmitter, Output, Input, inject, ViewChild, ElementRef, SimpleChanges } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { PreferenceService } from '../../../_services/user-preference.service';
import { AuthenticationService } from 'src/app/_services/authentication.service';
import { PreferenceKeys } from 'src/app/constants/preference-keys.constant';
import { ThemeService } from 'src/app/_services/theme.service';

@Component({
  selector: 'app-header',
  templateUrl: './header.component.html',
  styleUrl: './header.component.css'
})
export class HeaderComponent {
  private router = inject(Router);
  /** Light/dark theme switch (presentation only). */
  readonly theme = inject(ThemeService);
  /** Location trail shown in the header, derived from the current URL. */
  breadcrumbs: string[] = [];
  private navigationSubscription?: Subscription;
  @Output() onMenuToggled = new EventEmitter<boolean>();
  @Output() onProfileSwitch = new EventEmitter<string>();
  @Input() loggedInUser: any;
  @Input() profileSwitch: any;
  @Input() role: any;
  profileImageUrl: string;
  isMenuCollapsed: boolean = false;
  isTrialMode: boolean = false;
  daysLeft: number = 0;

  constructor(private preferenceService: PreferenceService,
    private auth: AuthenticationService,
  ) { }

  @ViewChild('fileInput') fileInput: ElementRef;

  triggerFileInput(): void {
    this.fileInput.nativeElement.click();
  }
  
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['loggedInUser'] && this.loggedInUser?._id) {
      this.loadMenuPreference();
    }
  }

  ngOnInit(): void {
    const subscription = this.auth.companySubscription.getValue();
    const user = this.auth.currentUserSubject.getValue();
    const subscriptionActive = ['active', 'authenticated'];
    if (!subscriptionActive.includes(subscription?.status) && user?.isTrial) {
      this.isTrialMode = true;
      this.daysLeft = parseInt(String(user?.daysLeft || 0));
    }
    this.updateBreadcrumbs(this.router.url);
    this.navigationSubscription = this.router.events.subscribe(event => {
      if (event instanceof NavigationEnd) this.updateBreadcrumbs(event.urlAfterRedirects);
    });
  }

  ngOnDestroy(): void {
    this.navigationSubscription?.unsubscribe();
  }

  /** Builds a readable location trail from the URL path. Display only; it does not navigate. */
  private updateBreadcrumbs(url: string): void {
    const path = (url || '').split('?')[0].split('#')[0];
    this.breadcrumbs = path
      .split('/')
      .filter(segment => segment && segment !== 'home')
      .map(segment => {
        try { return decodeURIComponent(segment); } catch { return segment; }
      })
      // Skip record identifiers; they are not meaningful as a location label.
      .filter(segment => !/^[0-9a-f]{24}$/i.test(segment) && !/^\d+$/.test(segment))
      .map(segment => segment
        .replace(/[-_]+/g, ' ')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .trim()
        .replace(/\b[a-z]/g, letter => letter.toUpperCase()));
  }
    
  private loadMenuPreference() {
  this.preferenceService.getPreferenceByKey(PreferenceKeys.MenuCollapseOrExpand, this.loggedInUser._id)
    .subscribe({
      next: (response: any) => {
        const preferences = response?.data?.preferences || [];
        if (!preferences || preferences.length === 0) {
          this.isMenuCollapsed = false;
          if (window.innerWidth >= 768) this.onMenuToggled.emit(false);
          return;
        }
        const match = preferences.find((pref: any) =>
          pref?.preferenceOptionId?.preferenceKey === PreferenceKeys.MenuCollapseOrExpand
        );
        if (match?.preferenceOptionId?.preferenceValue === 'collapsed') {
          this.isMenuCollapsed = true;
          if (window.innerWidth >= 768) this.onMenuToggled.emit(true);
        } else {
          this.isMenuCollapsed = false;
          if (window.innerWidth >= 768) this.onMenuToggled.emit(false);
        }
      },
      error: (err) => {
        console.error('Failed to load menu preference', err);
        this.isMenuCollapsed = false;
        if (window.innerWidth >= 768) this.onMenuToggled.emit(false);
      }
    });
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      const file = input.files[0];
      const reader = new FileReader();

      reader.onload = () => {
        const base64String = (reader.result as string).split(',')[1]; // Get base64 without prefix
        const extension = file.name.split('.').pop()?.toLowerCase();
        const currentUser = JSON.parse(localStorage.getItem('currentUser') || '{}');

        const payload = {
          profileImage: [
            {
              attachmentSize: file.size,
              extention: extension,
              file: base64String // base64 string of the file
            }
          ]
        };

        // Optionally set image preview
        this.profileImageUrl = reader.result as string;

        // Upload to backend
        this.preferenceService.uploadProfileImage(currentUser?.id, payload).subscribe({
          next: (response) => {
            this.auth.GetMe(currentUser.id).subscribe((response: any) => {
              this.loggedInUser = response && response.data.users;
            });
          },
          error: (error) => {
            console.error('Upload failed:', error);
          }
        });
      };

      reader.readAsDataURL(file); // Trigger FileReader
    }
  }

  toggleMenu() {
    this.isMenuCollapsed = !this.isMenuCollapsed;
    this.onMenuToggled.emit(this.isMenuCollapsed);

    const menuState = this.isMenuCollapsed ? 'collapsed' : 'expanded';
    this.preferenceService.createOrUpdatePreference(
      this.loggedInUser._id,
      PreferenceKeys.MenuCollapseOrExpand,
      menuState
    ).subscribe();
  }

  switchView(view: string) {
    this.onProfileSwitch.emit(view);
    const selectedAppMode = view?.toLowerCase() === 'admin' ? 'admin' : 'user';
    this.preferenceService.createOrUpdatePreference(
      this.loggedInUser._id,
      PreferenceKeys.AppMode,
      selectedAppMode
    ).subscribe();
  }

  onLogout() {
    localStorage.removeItem('roleName');
    localStorage.removeItem('jwtToken');
    localStorage.removeItem('user.email');
    localStorage.removeItem('adminView');
    localStorage.removeItem('roleId');
    localStorage.removeItem('currentUser');
    localStorage.removeItem('rememberMe');
    localStorage.removeItem('loginTime');
    window.location.reload();
    this.router.navigateByUrl('/login');
  }

  goToPurchase() {
    this.router.navigate(['/subscription/plans']);
  }
}
