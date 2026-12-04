'use strict';

class ArabyBotWebhookApi {
  constructor() {
    this.name = 'arabyBotWebhookApi';
    this.displayName = 'ArabyBot Store Webhook';
    this.icon = 'file:arabybot.svg';
    this.documentationUrl = 'https://arabybot.com/guides/store-webhooks';
    this.properties = [
      {
        displayName: 'Webhook Secret',
        name: 'secret',
        type: 'string',
        typeOptions: { password: true },
        default: '',
        required: true,
        description: 'The «Signing secret» ArabyBot shows under this webhook address in Store settings → Connect other software → «Connect your systems (webhooks)». Every delivery is checked against it.',
      },
    ];
  }
}

module.exports = { ArabyBotWebhookApi };
