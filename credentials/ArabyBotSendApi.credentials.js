'use strict';

class ArabyBotSendApi {
  constructor() {
    this.name = 'arabyBotSendApi';
    this.displayName = 'ArabyBot WhatsApp Send API';
    this.icon = 'file:arabybot.svg';
    this.documentationUrl = 'https://arabybot.com/developers';
    this.properties = [
      {
        displayName: 'API Key',
        name: 'apiKey',
        type: 'string',
        typeOptions: { password: true },
        default: '',
        required: true,
        placeholder: 'abk_…',
        description: 'The send key from «Developer tools» in your ArabyBot dashboard',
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
        url: '/api/v1/me',
      },
    };
  }
}

module.exports = { ArabyBotSendApi };
