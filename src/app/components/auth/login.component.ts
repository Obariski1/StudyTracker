import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="login-container">
      <div class="login-layout">
        <div class="login-brand" aria-label="Philine's Lern Tracker">
          <div class="login-brand-mark" aria-hidden="true">P<span>.</span></div>
          <div class="login-brand-name">Philine's <span>Lern Tracker</span></div>
        </div>

        <div class="login-card">
          <div class="login-eyebrow">ADMIN BEREICH</div>
          <h1>Willkommen zurück<span>.</span></h1>
          <p class="subtitle">Melde dich bei deinem Lern Tracker an.</p>

          <form (ngSubmit)="onSubmit()">
            <div class="form-group">
              <label for="email">E-Mail</label>
              <input id="email" type="email" [(ngModel)]="email" name="email" required autocomplete="username" placeholder="admin@email.com" />
            </div>

            <div class="form-group">
              <label for="password">Passwort</label>
              <input id="password" type="password" [(ngModel)]="password" name="password" required autocomplete="current-password" placeholder="••••••••" />
            </div>

            @if (errorMessage()) {
              <div class="error-message" role="alert">{{ errorMessage() }}</div>
            }

            <button type="submit" [disabled]="loading()" class="submit-btn">
              <span>{{ loading() ? 'Anmeldung läuft...' : 'Anmelden' }}</span><span aria-hidden="true">→</span>
            </button>
          </form>
        </div>
        <div class="login-footer">PHILINE'S LERN TRACKER</div>
      </div>
    </div>
  `,
  styles: [`
    .login-container {
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      background: linear-gradient(135deg, #f472b6 0%, #ec4899 100%);
      padding: 20px;
    }

    .login-card {
      background: white;
      border-radius: 10px;
      box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
      padding: 40px;
      width: 100%;
      max-width: 400px;
    }

    h1 {
      text-align: center;
      color: #333;
      margin-bottom: 10px;
      font-size: 28px;
    }

    .subtitle {
      text-align: center;
      color: #666;
      margin-bottom: 30px;
      font-size: 14px;
    }

    form {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .form-group {
      display: flex;
      flex-direction: column;
    }

    label {
      margin-bottom: 8px;
      color: #333;
      font-weight: 500;
      font-size: 14px;
    }

    input {
      padding: 12px;
      border: 1px solid #ddd;
      border-radius: 5px;
      font-size: 14px;
      transition: border-color 0.3s;
    }

    input:focus {
      outline: none;
      border-color: #f472b6;
      box-shadow: 0 0 0 3px rgba(244, 114, 182, 0.1);
    }

    .error-message {
      background-color: #fee;
      color: #c33;
      padding: 12px;
      border-radius: 5px;
      font-size: 14px;
      border-left: 4px solid #c33;
    }

    .submit-btn {
      padding: 12px;
      background: linear-gradient(135deg, #f472b6 0%, #ec4899 100%);
      color: white;
      border: none;
      border-radius: 5px;
      font-size: 16px;
      font-weight: 600;
      cursor: pointer;
      transition: transform 0.2s, box-shadow 0.2s;
    }

    .submit-btn:hover:not(:disabled) {
      transform: translateY(-2px);
      box-shadow: 0 5px 20px rgba(244, 114, 182, 0.4);
    }

    .submit-btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .login-container {
      min-height: calc(100vh - 60px);
      background: #fff6fa;
      background-image: linear-gradient(#f6e5ed 1px, transparent 1px), linear-gradient(90deg, #f6e5ed 1px, transparent 1px);
      background-size: 40px 40px;
    }
    .login-card {
      max-width: 430px;
      padding: 48px;
      border: 1px solid #e6e3e3;
      border-top: 5px solid #e85da4;
      border-radius: 6px;
      box-shadow: 0 16px 50px rgba(40, 35, 38, .08);
    }
    h1 { color: #242427; text-align: left; font-size: 26px; line-height: 1.15; }
    .subtitle { color: #80777d; text-align: left; font: 11px 'DM Mono', monospace; text-transform: uppercase; }
    label { color: #4a4549; font-size: 12px; font-weight: 700; }
    input { background: #faf9f8; border-color: #e1dddd; font-family: inherit; }
    .submit-btn { background: #b73576; border-radius: 4px; font-family: inherit; font-size: 13px; }
    .submit-btn:hover:not(:disabled) { background: #bb407c; box-shadow: none; transform: none; }
    @media (max-width: 480px) { .login-card { padding: 30px 24px; } }

    .login-container {
      min-height: 100dvh;
      padding: 32px 20px;
      background-color: #fff7fb;
      background-image: linear-gradient(#f7eaf0 1px, transparent 1px), linear-gradient(90deg, #f7eaf0 1px, transparent 1px);
      background-size: 42px 42px;
    }
    .login-layout { width: 100%; max-width: 440px; }
    .login-brand { display: flex; align-items: center; gap: 12px; margin: 0 0 22px 4px; }
    .login-brand-mark { color: #a92f6d; font-size: 36px; font-weight: 800; line-height: 1; }
    .login-brand-mark span, h1 span { color: #e75da3; }
    .login-brand-name { color: #642b49; font-size: 14px; font-weight: 800; line-height: 1.25; }
    .login-brand-name span { display: block; color: #93657c; font-size: 11px; font-weight: 600; }
    .login-card { max-width: none; padding: 38px; border: 1px solid #efdce6; border-top: 4px solid #e75da3; border-radius: 6px; box-shadow: 0 16px 50px rgba(100, 43, 73, .07); }
    .login-eyebrow { margin-bottom: 12px; color: #a45b7e; font: 10px 'DM Mono', monospace; }
    h1 { margin-bottom: 9px; color: #642b49; font-size: 27px; line-height: 1.2; letter-spacing: 0; }
    .subtitle { margin-bottom: 29px; color: #886b7a; font: 13px 'Syne', sans-serif; line-height: 1.5; text-transform: none; }
    form { gap: 18px; }
    label { margin-bottom: 7px; color: #70415b; font-size: 12px; font-weight: 700; }
    input { min-height: 46px; padding: 12px 14px; border: 1px solid #eadce3; border-radius: 4px; background: #fffafd; color: #3d2933; font: 13px 'Syne', sans-serif; }
    input:focus { border-color: #c64b87; outline: 2px solid #f1c5db; outline-offset: 1px; box-shadow: none; }
    .error-message { margin: 0; border-radius: 4px; font-size: 12px; line-height: 1.5; }
    .submit-btn { display: flex; align-items: center; justify-content: space-between; min-height: 47px; margin-top: 5px; padding: 12px 16px; background: #b73576; color: #fff; font: 700 13px 'Syne', sans-serif; }
    .submit-btn span:last-child { font-size: 18px; line-height: 1; }
    .submit-btn:focus-visible { outline: 2px solid #9c2c64; outline-offset: 3px; }
    .login-footer { margin: 20px 4px 0; color: #ab8b9b; font: 10px 'DM Mono', monospace; }
    @media (max-width: 480px) { .login-card { padding: 30px 24px; } h1 { font-size: 24px; } }
  `]
})
export class LoginComponent {
  private authService = inject(AuthService);
  private router = inject(Router);

  email = '';
  password = '';
  loading = signal(false);
  errorMessage = signal('');

  async onSubmit() {
    if (!this.email || !this.password) {
      this.errorMessage.set('Please fill in all fields');
      return;
    }

    this.loading.set(true);
    this.errorMessage.set('');

    try {
      await this.authService.signIn(this.email, this.password);
      this.router.navigate(['/main']);
    } catch (error: any) {
      this.errorMessage.set(error.message || 'Invalid credentials. Please try again.');
      console.error('Auth error:', error);
    } finally {
      this.loading.set(false);
    }
  }
}

