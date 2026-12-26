const API_BASE_URL = '/api'; // Cookie-based authentication requires same-origin API requests.

const throwIfNotOk = async (response: Response) => {
  if (response.status === 401) window.dispatchEvent(new Event('chainproof:session-expired'));
  if (!response.ok) {
    const text = await response.text();
    let errorMsg = `HTTP error ${response.status}`;
    try {
      const json = JSON.parse(text);
      errorMsg = json.error || errorMsg;
    } catch {
      errorMsg = text && !text.trim().startsWith('<') ? text.slice(0,500) : errorMsg;
    }
    throw new Error(errorMsg);
  }
  return response;
};

export const evidenceAPI = {
  getEvidence: (id: string) => ({
    queryKey: ['evidence', id],
    queryFn: async () => {
      const response = await fetch(`${API_BASE_URL}/evidence/${encodeURIComponent(id)}`);
      await throwIfNotOk(response);
      return response.json();
    },
  }),
  get: async (id: string) => {
    const response = await fetch(`${API_BASE_URL}/evidence/${encodeURIComponent(id)}`);
    await throwIfNotOk(response);
    return response.json();
  },
  list: async () => {
    const response = await fetch(`${API_BASE_URL}/evidence`);
    await throwIfNotOk(response);
    return response.json();
  },
  history: async (id: string) => {
    const response = await fetch(`${API_BASE_URL}/evidence/${encodeURIComponent(id)}/history`);
    await throwIfNotOk(response);
    return response.json();
  },
  logs: async () => {
    const response = await fetch(`${API_BASE_URL}/evidence/logs`);
    await throwIfNotOk(response);
    return response.json();
  },
  register: async (formData: FormData) => {
    const response = await fetch(`${API_BASE_URL}/evidence/register`, {
      method: 'POST',
      body: formData,
    });
    await throwIfNotOk(response);
    return response.json();
  },
  transfer: async (id: string, newOwner: string, txnId: string) => {
    const response = await fetch(`${API_BASE_URL}/evidence/${encodeURIComponent(id)}/transfer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newOwner, txnId }),
    });
    await throwIfNotOk(response);
    return response.json();
  },
  certificate: async (id: string) => {
    const response = await fetch(`${API_BASE_URL}/evidence/${encodeURIComponent(id)}/certificate`);
    await throwIfNotOk(response);
    return response.arrayBuffer();
  },
  verify: async (id: string, file: File, metadata?: unknown) => {
    const formData = new FormData();
    formData.append('id', id);
    if (file) {
      formData.append('file', file);
    }
    if (metadata) {
      formData.append('metadata', JSON.stringify(metadata));
    }

    const response = await fetch(`${API_BASE_URL}/evidence/verify`, {
      method: 'POST',
      body: formData,
    });
    await throwIfNotOk(response);
    return response.json();
  },
};

