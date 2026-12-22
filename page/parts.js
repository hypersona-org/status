/** The rows of the page, in order (Figma v244), and the checks in .upptimerc.yml behind each. `verb` is for the headline. */
export const parts = [
  { name: 'Sign in', note: 'app.hypersona.org', verb: 'is', checks: { 'sign-in': 'Sign in' } },
  { name: 'Your data and your apps', note: 'Reading and saving', verb: 'are', checks: { data: 'Your data and your apps' } },
  { name: 'Assistants', note: 'Claude, ChatGPT and others', verb: 'are', checks: { assistants: 'Assistants' } },
  { name: 'ShapeHub', note: 'shapehub.org', verb: 'is', checks: { shapehub: 'ShapeHub' } },
  { name: 'Folio, Chronicle, Recall and Pulse', note: 'Our own apps', verb: 'is',
    checks: { folio: 'Folio', chronicle: 'Chronicle', recall: 'Recall', pulse: 'Pulse' } },
]

export const repository = 'hypersona-org/status'
