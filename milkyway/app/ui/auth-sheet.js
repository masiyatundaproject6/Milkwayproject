// Sign-in sheet (email + password through supabase-js, loaded only when this opens).
import { t, lang, languages, setLanguage } from '../core/i18n.js';
import { supabase } from '../core/net.js';
import { Sheet } from './sheet.js';
import { h, icon, toast } from './dom.js';
import { registrationIdentity } from '../data/usernames.js';
import { profiles } from '../data/profiles.js';
import { EmailActionSheet } from './email-action-sheet.js';

function passwordControl(input) {
  const toggle = h('button', {
    class: 'auth-password-toggle',
    type: 'button',
    'aria-label': t('showPassword'),
    'aria-pressed': 'false',
    onclick: () => {
      const visible = input.type === 'password';
      input.type = visible ? 'text' : 'password';
      toggle.setAttribute('aria-label', t(visible ? 'hidePassword' : 'showPassword'));
      toggle.setAttribute('aria-pressed', String(visible));
    },
  }, h('span', { html: icon.eye }));
  return h('div', { class: 'auth-password-field' }, input, toggle);
}

function authError(error) {
  const message = String(error?.message || '');
  if (/username.*reserved|reserved.*username/i.test(message)) return t('usernameReserved');
  if (/username.*(duplicate|already exists)|duplicate key/i.test(message)) return t('usernameTaken');
  if (/username.*3.?20|username.*lowercase/i.test(message)) return t('usernameRule');
  if (/invalid login credentials/i.test(message)) return 'Email or password is incorrect. Check your details and try again.';
  if (/user already registered|already been registered/i.test(message)) return 'An account with this email already exists. Sign in instead.';
  if (/password.*(weak|short|least)/i.test(message)) return t('passwordRule');
  if (/invalid email/i.test(message)) return 'Enter a valid email address.';
  return message || 'We could not complete that request. Please try again.';
}

function fieldError(input) {
  if (input.validity.valueMissing) return `${input.getAttribute('aria-label') || 'This field'} is required.`;
  if (input.validity.typeMismatch) return 'Enter a valid email address.';
  if (input.validity.tooShort) return t('passwordRule');
  if (input.type === 'tel' && input.validity.patternMismatch) return t('whatsappNumberRule');
  if (input.validity.patternMismatch) return t('usernameRule');
  return '';
}

export class AuthSheet {
  constructor() {
    this.sheet = new Sheet({ title: t('signIn'), className: 'auth-sheet' });
    const username = h('input', {
      id: 'auth-username', class: 'field', type: 'text', autocomplete: 'username', autocapitalize: 'none',
      placeholder: t('usernameOptionalPlaceholder'), 'aria-label': t('username'), maxlength: 20,
    });
    const email = h('input', {
      id: 'auth-email', class: 'field', type: 'email', autocomplete: 'email', inputmode: 'email', autocapitalize: 'none',
      placeholder: t('emailPlaceholder'),
      'aria-label': t('email'), required: true,
    });
    const whatsapp = h('input', {
      id: 'auth-whatsapp', class: 'field', type: 'tel', autocomplete: 'tel', inputmode: 'tel',
      placeholder: t('whatsappNumberPlaceholder'), 'aria-label': t('whatsappNumber'),
      pattern: '\\+[1-9][0-9]{7,14}',
    });
    const password = h('input', {
      id: 'auth-password', class: 'field', type: 'password', autocomplete: 'current-password',
      placeholder: t('passwordPlaceholder'), 'aria-label': t('password'), required: true,
    });
    const confirmation = h('input', {
      id: 'auth-confirmation', class: 'field', type: 'password', autocomplete: 'new-password',
      placeholder: t('confirmPasswordPlaceholder'), 'aria-label': t('confirmPassword'), minlength: 8,
    });
    const usernameWrap = h('div', { class: 'auth-field-wrap', hidden: true },
      h('label', { class: 'auth-label', for: username.id }, t('username')), username);
    const usernameSuggestions = h('div', {
      class: 'auth-username-suggestions', hidden: true, role: 'group', 'aria-label': 'Username suggestions',
    });
    const emailWrap = h('div', { class: 'auth-field-wrap' },
      h('label', { class: 'auth-label', for: email.id }, t('email')), email);
    const whatsappWrap = h('div', { class: 'auth-field-wrap', hidden: true },
      h('label', { class: 'auth-label', for: whatsapp.id }, t('whatsappNumber')), whatsapp);
    const passwordWrap = h('div', { class: 'auth-field-wrap' },
      h('label', { class: 'auth-label', for: password.id }, t('password')), passwordControl(password));
    const confirmationWrap = h('div', { class: 'auth-field-wrap', hidden: true },
      h('label', { class: 'auth-label', for: confirmation.id }, t('confirmPassword')), passwordControl(confirmation));
    const usernameError = h('span', { class: 'auth-field-error', id: 'auth-username-error', 'aria-live': 'polite' });
    const emailError = h('span', { class: 'auth-field-error', id: 'auth-email-error', 'aria-live': 'polite' });
    const whatsappError = h('span', { class: 'auth-field-error', id: 'auth-whatsapp-error', 'aria-live': 'polite' });
    const passwordError = h('span', { class: 'auth-field-error', id: 'auth-password-error', 'aria-live': 'polite' });
    const confirmationError = h('span', { class: 'auth-field-error', id: 'auth-confirmation-error', 'aria-live': 'polite' });
    username.setAttribute('aria-describedby', usernameError.id);
    email.setAttribute('aria-describedby', emailError.id);
    whatsapp.setAttribute('aria-describedby', whatsappError.id);
    password.setAttribute('aria-describedby', passwordError.id);
    confirmation.setAttribute('aria-describedby', confirmationError.id);
    usernameWrap.append(usernameSuggestions, usernameError);
    emailWrap.append(emailError);
    whatsappWrap.append(whatsappError);
    passwordWrap.append(passwordError);
    confirmationWrap.append(confirmationError);
    const subtitle = h('p', { class: 'auth-subtitle' }, t('authSignInSubtitle'));
    const message = h('p', { class: 'auth-message', role: 'status', 'aria-live': 'polite' });
    const confirmationNotice = h('button', {
      class: 'auth-message auth-confirmation-notice', type: 'button', hidden: true,
      'aria-haspopup': 'dialog', 'aria-live': 'polite',
    }, t('confirmEmailSent'));
    const submit = h('button', { class: 'pill-btn hot wide auth-submit', type: 'submit' }, t('signIn'));
    const signInMode = h('button', {
      class: 'auth-mode-button is-active', type: 'button', 'aria-pressed': 'true',
    }, t('authModeSignIn'));
    const signUpMode = h('button', {
      class: 'auth-mode-button', type: 'button', 'aria-pressed': 'false',
    }, t('authModeSignUp'));
    const modeSwitcher = h('div', {
      class: 'auth-mode-switcher', role: 'group', 'aria-label': t('authModeLabel'),
    }, signInMode, signUpMode);
    const policyLink = h('a', { class: 'link center', href: '/privacy.html' }, t('privacyPolicy'));
    const emailActionSheet = new EmailActionSheet();
    confirmationNotice.setAttribute('aria-controls', emailActionSheet.sheet.root.id);
    let submittedEmail = '';
    let emailActionKind = 'confirm';
    confirmationNotice.addEventListener('click', () => {
      emailActionSheet.open({ email: submittedEmail, kind: emailActionKind });
    });
    const close = h('button', {
      class: 'auth-close', type: 'button', 'aria-label': t('close'), title: t('close'),
      onclick: () => this.sheet.close(),
    }, h('span', { html: icon.close }));
    const forgotPassword = h('button', {
      class: 'link auth-forgot', type: 'button',
      onclick: async () => {
        if (!validate(email)) { email.focus(); return; }
        forgotPassword.disabled = true;
        confirmationNotice.hidden = true;
        message.textContent = t('loading');
        try {
          const sb = await supabase();
          submittedEmail = email.value.trim();
          const { error } = await sb.auth.resetPasswordForEmail(submittedEmail, {
            redirectTo: `${location.origin}/milkyway/`,
          });
          if (error) throw error;
          emailActionKind = 'reset';
          confirmationNotice.textContent = `${t('resetSent')} ${submittedEmail}.`;
          confirmationNotice.hidden = false;
          message.textContent = '';
          emailActionSheet.open({ email: submittedEmail, kind: emailActionKind });
        } catch (error) {
          message.textContent = authError(error);
        } finally {
          forgotPassword.disabled = false;
        }
      },
    }, t('forgotPassword'));
    const google = h('button', {
      class: 'auth-google',
      type: 'button',
      onclick: async () => {
        google.disabled = true;
        message.textContent = t('loading');
        try {
          const sb = await supabase();
          const { error } = await sb.auth.signInWithOAuth({
            provider: 'google',
            options: { redirectTo: `${location.origin}/milkyway/` },
          });
          if (error) throw error;
        } catch (error) {
          message.textContent = authError(error);
          google.disabled = false;
        }
      },
    }, h('span', { class: 'auth-google-mark', 'aria-hidden': 'true' }, 'G'), t('continueWithGoogle'));
    let mode = 'signin';
    const fieldErrors = new Map([
      [username, usernameError], [email, emailError], [whatsapp, whatsappError],
      [password, passwordError], [confirmation, confirmationError],
    ]);
    const validate = input => {
      const error = fieldErrors.get(input);
      if (!error) return input.checkValidity();
      const text = fieldError(input);
      error.textContent = text;
      input.toggleAttribute('aria-invalid', Boolean(text));
      return !text;
    };
    const renderUsernameSuggestions = suggestions => {
      usernameSuggestions.replaceChildren(...suggestions.map(value => h('button', {
        class: 'link auth-username-suggestion', type: 'button',
        'aria-label': `Use username ${value}`,
        onclick: () => {
          username.value = value;
          username.removeAttribute('aria-invalid');
          usernameError.textContent = '';
          usernameSuggestions.replaceChildren();
          usernameSuggestions.hidden = true;
          message.textContent = '';
          username.focus();
        },
      }, `@${value}`)));
      usernameSuggestions.hidden = suggestions.length === 0;
    };
    const showUsernameSuggestions = (suggestions, reason) => {
      username.setAttribute('aria-invalid', 'true');
      usernameError.textContent = t(reason === 'reserved' ? 'usernameReserved'
        : reason === 'invalid' ? 'usernameRule' : 'usernameTaken');
      renderUsernameSuggestions(suggestions);
      message.textContent = '';
      username.focus();
    };
    for (const input of fieldErrors.keys()) {
      input.addEventListener('blur', () => validate(input));
      input.addEventListener('input', () => {
        if (input.getAttribute('aria-invalid') === 'true') validate(input);
        if (input === username) {
          usernameSuggestions.replaceChildren();
          usernameSuggestions.hidden = true;
        }
      });
    }
    const setMode = next => {
      mode = next;
      const creating = mode === 'signup';
      this.sheet.title = creating ? t('createAccount') : t('signIn');
      modeSwitcher.setAttribute('aria-label', t('authModeLabel'));
      signInMode.textContent = t('authModeSignIn');
      signUpMode.textContent = t('authModeSignUp');
      signInMode.setAttribute('aria-pressed', String(!creating));
      signUpMode.setAttribute('aria-pressed', String(creating));
      signInMode.classList.toggle('is-active', !creating);
      signUpMode.classList.toggle('is-active', creating);
      subtitle.textContent = t(creating ? 'authSignUpSubtitle' : 'authSignInSubtitle');
      submit.textContent = creating ? t('createAccount') : t('signIn');
      form.dataset.mode = mode;
      usernameWrap.hidden = !creating;
      whatsappWrap.hidden = !creating;
      usernameSuggestions.replaceChildren();
      usernameSuggestions.hidden = true;
      username.required = false;
      whatsapp.required = false;
      confirmationWrap.hidden = !creating;
      confirmation.required = creating;
      forgotPassword.hidden = creating;
      password.autocomplete = creating ? 'new-password' : 'current-password';
      password.minLength = creating ? 8 : 0;
      password.placeholder = t(creating ? 'newPasswordPlaceholder' : 'passwordPlaceholder');
      message.textContent = '';
      confirmationNotice.hidden = true;
      confirmation.removeAttribute('aria-invalid');
      for (const input of fieldErrors.keys()) {
        input.removeAttribute('aria-invalid');
        fieldErrors.get(input).textContent = '';
      }
    };
    this.setMode = setMode;
    signInMode.addEventListener('click', () => setMode('signin'));
    signUpMode.addEventListener('click', () => setMode('signup'));
    confirmation.addEventListener('input', () => {
      confirmation.removeAttribute('aria-invalid');
      message.textContent = '';
    });
    email.addEventListener('input', () => {
      if (!confirmationNotice.hidden) confirmationNotice.hidden = true;
    });
    const form = h('form', {
      class: 'stack auth-form',
      'data-mode': mode,
      onsubmit: async event => {
        event.preventDefault();
        const fields = mode === 'signup'
          ? [email, whatsapp, password, confirmation]
          : [email, password];
        const invalid = fields.filter(input => !validate(input));
        if (invalid.length) {
          invalid[0].focus();
          return;
        }
        if (mode === 'signup' && password.value !== confirmation.value) {
          confirmation.setAttribute('aria-invalid', 'true');
          confirmationError.textContent = t('passwordMismatch');
          confirmation.focus();
          return;
        }
        submit.disabled = true;
        signInMode.disabled = true;
        signUpMode.disabled = true;
        google.disabled = true;
        forgotPassword.disabled = true;
        confirmationNotice.hidden = true;
        submit.dataset.loading = 'true';
        message.textContent = t('loading');
        try {
          const sb = await supabase();
          let result;
          let identity = null;
          if (mode === 'signup') {
            identity = await registrationIdentity(sb, {
              email: email.value.trim(),
              requestedUsername: username.value,
              suggestConflicts: true,
            });
            if (identity.suggestions?.length) {
              showUsernameSuggestions(identity.suggestions, identity.suggestionReason);
              return;
            }
            renderUsernameSuggestions([]);
            result = await sb.auth.signUp({
              email: email.value.trim(),
              password: password.value,
              options: {
                emailRedirectTo: `${location.origin}/milkyway/`,
                data: {
                  username: identity.username,
                  full_name: identity.displayName,
                  display_name: identity.displayName,
                  username_auto_generated: identity.usernameAutoGenerated,
                  whatsapp_phone: whatsapp.value.trim(),
                },
              },
            });
          } else {
            result = await sb.auth.signInWithPassword({ email: email.value.trim(), password: password.value });
          }
          const { data, error } = result;
          if (error) throw error;
          if (mode === 'signup' && data.user?.id && identity) {
            const profile = {
              id: data.user.id,
              full_name: identity.displayName,
              name: identity.displayName,
              username: identity.username,
              avatar: '',
            };
            profiles.update(profile);
            if (data.session) {
              const { error: profileError } = await sb.from('mw_profiles').upsert({
                id: data.user.id,
                display_name: identity.displayName,
                username: identity.username,
                avatar_url: '',
              }, { onConflict: 'id' });
              if (profileError) throw profileError;
            }
          }
          password.value = '';
          confirmation.value = '';
          whatsapp.value = '';
          if (mode === 'signup' && !data.session) {
            submittedEmail = email.value.trim();
            emailActionKind = 'confirm';
            message.textContent = '';
            confirmationNotice.textContent = t('confirmEmailSent');
            confirmationNotice.hidden = false;
            emailActionSheet.open({ email: submittedEmail, kind: emailActionKind });
            return;
          }
          message.textContent = '';
          this.sheet.close();
          toast(mode === 'signup' ? t('accountCreated') : '✓');
        } catch (error) {
          message.textContent = authError(error);
        } finally {
          submit.disabled = false;
          signInMode.disabled = false;
          signUpMode.disabled = false;
          google.disabled = false;
          forgotPassword.disabled = mode === 'signup';
          delete submit.dataset.loading;
        }
      },
    },
    modeSwitcher,
    subtitle,
    usernameWrap,
    emailWrap,
    whatsappWrap,
    passwordWrap,
    forgotPassword,
    confirmationWrap,
    submit,
    message,
    confirmationNotice,
    h('div', { class: 'auth-divider', 'aria-hidden': 'true' }, h('span'), h('b', {}, t('or')), h('span')),
    google,
    policyLink);
    this.sheet.panel.append(close);
    const languageSheet = new Sheet({ title: t('language'), className: 'language-sheet' });
    const languageButton = h('button', {
      class: 'auth-language-button', type: 'button', 'aria-haspopup': 'dialog',
      onclick: () => languageSheet.open(),
    }, h('span', { 'aria-hidden': 'true' }, '🌐'),
    h('span', {}, languages.find(item => item.code === lang)?.name || 'English'),
    h('span', { class: 'auth-language-chevron', 'aria-hidden': 'true' }, '⌄'));
    languageSheet.body.classList.add('language-options');
    for (const item of languages) {
      languageSheet.body.append(h('button', {
        class: 'language-option',
        type: 'button',
        'aria-pressed': String(item.code === lang),
        onclick: () => setLanguage(item.code),
      }, h('span', {}, item.name), h('span', { class: 'language-option-check', 'aria-hidden': 'true' }, item.code === lang ? '✓' : '')));
    }
    this.sheet.body.append(form, languageButton);
  }
  open(mode = 'signin') {
    this.setMode(mode === 'signup' ? 'signup' : 'signin');
    this.sheet.open();
  }
}
