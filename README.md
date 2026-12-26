# Contract Review

A small web app for reading a PDF contract and asking questions about it, side by side. Answers come from an [n8n](https://n8n.io) workflow. Built with plain HTML, CSS and JavaScript.

## Key features

- Upload a PDF by choosing a file or dragging it onto the page.
- Read the contract on the left while chatting on the right. Each panel scrolls on its own.
- Each answer can show the supporting contract citations and a short reasoning.
- Clear messages when something goes wrong, with your question kept so you can resend it.

## Run it locally

1. Download or clone this repository.
2. Double-click `index.html` to open it in your browser.

There is nothing to install or build.

## Connect your n8n workflow

Set `WEBHOOK_URL` at the top of `app.js` to your workflow's webhook address.

- A `/webhook-test/` address works for one message each time you click **Execute workflow** in n8n.
- For everyday use, activate the workflow and use the `/webhook/` address.

The app sends a `POST` request as `multipart/form-data`:

| Field | Content |
| --- | --- |
| `data` | The PDF file |
| `message` | Your question |

The workflow must allow requests from the browser (CORS) and reply with this JSON:

```json
{
  "response": "The answer",
  "citation": ["Clause text with its section or page"],
  "reasoning": "How the citations support the answer"
}
```

## Privacy

The whole contract is sent to your n8n workflow with every question. Do not put a live webhook address in a public repository, because anyone could send requests to it.
