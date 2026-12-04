'use strict';

const { createHmac } = require('crypto');

/**
 * An OTP app's public key, and its secret when the app has «Sign requests» on: every request
 * then carries X-Signature = sha256=<HMAC-SHA256 of the exact body sent>.
 */
class ArabyBotOtpApi {
  constructor() {
    this.name = 'arabyBotOtpApi';
    this.displayName = 'ArabyBot WhatsApp OTP API';
    this.icon = 'file:arabybot.svg';
    this.documentationUrl = 'https://arabybot.com/guides/whatsapp-otp-api';
    this.properties = [
      {
        displayName: 'Public Key',
        name: 'publicKey',
        type: 'string',
        default: '',
        required: true,
        placeholder: 'ab_otp_…',
        description: 'The public key of your OTP app (ArabyBot dashboard → OTP)',
      },
      {
        displayName: 'Secret',
        name: 'secret',
        type: 'string',
        typeOptions: { password: true },
        default: '',
        placeholder: 'sk_otp_…',
        description: 'Needed only when the app has «Sign requests» switched on. Every request is then signed with it.',
      },
    ];
    this.test = {
      request: {
        baseURL: 'https://app.arabybot.com',
        url: '/wa_otp_api/ping',
      },
    };
  }

  async authenticate(credentials, requestOptions) {
    const options = { ...requestOptions, headers: { ...(requestOptions.headers || {}) } };
    options.headers['X-Public-Key'] = String(credentials.publicKey || '');
    if (credentials.secret) {
      let raw = '';
      if (typeof options.body === 'string') {
        raw = options.body;
      } else if (options.body && typeof options.body === 'object' && Object.keys(options.body).length > 0) {
        raw = JSON.stringify(options.body);
        options.body = raw; // what is signed is exactly what is sent
        options.headers['Content-Type'] = 'application/json';
      }
      options.headers['X-Signature'] = 'sha256=' + createHmac('sha256', String(credentials.secret)).update(raw).digest('hex');
    }
    return options;
  }
}

module.exports = { ArabyBotOtpApi };
