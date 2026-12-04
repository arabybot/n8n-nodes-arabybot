'use strict';

class ArabyBotStoreApi {
  constructor() {
    this.name = 'arabyBotStoreApi';
    this.displayName = 'ArabyBot Store API';
    this.icon = 'file:arabybot.svg';
    this.documentationUrl = 'https://arabybot.com/guides/store-api-orders';
    this.properties = [
      {
        displayName: 'API Key',
        name: 'apiKey',
        type: 'string',
        typeOptions: { password: true },
        default: '',
        required: true,
        placeholder: 'abst_…',
        description: 'A store key from Store settings → Connect other software → API keys. Changing orders, stock or prices needs a key with write access.',
      },
    ];
    this.authenticate = {
      type: 'generic',
      properties: {
        headers: {
          Authorization: '=Bearer {{$credentials.apiKey}}',
        },
      },
    };
    this.test = {
      request: {
        baseURL: 'https://app.arabybot.com',
        url: '/store_api/v1/store',
      },
    };
  }
}

module.exports = { ArabyBotStoreApi };
