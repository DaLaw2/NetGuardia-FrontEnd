export const createWebSocket = (url, onMessage, onError) => {
    const ws = new WebSocket(url);

    ws.onmessage = (event) => {
        try {
            const data = JSON.parse(event.data);
            onMessage(data);
        } catch (error) {
            console.error("Failed to parse WebSocket message:", error);
        }
    };

    ws.onerror = (error) => {
        console.error("WebSocket Error:", error);
        if (onError) onError(error);
    };

    return ws;
};

export const fetchData = async (url, onSuccess, onError) => {
    try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);
        const data = await response.text();
        onSuccess(data);
    } catch {
        // 只输出简单的错误描述，不包含错误对象
        console.error(`Failed to fetch data from URL: ${url}`);
        if (onError) onError();
    }
};

export const putData = async (url, payload, onSuccess, onError) => {
    try {
        const response = await fetch(url, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify(payload),
        });

        if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

        const contentType = response.headers.get("Content-Type");
        const isJsonResponse = contentType && contentType.includes("application/json");

        const data = isJsonResponse ? await response.json() : null;

        if (onSuccess) onSuccess(data);
    } catch (error) {
        console.error(`Failed to send PUT request to URL: ${url}`, error);
        if (onError) onError(error);
    }
};


export const deleteData = async (url, data, onSuccess, onError) => {
    try {
        const response = await fetch(url, {
            method: "DELETE",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify(data), // 傳遞 body，確保 IP 和 Port 在 data 內
        });

        if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

        const responseData = await response.text();
        if (onSuccess) onSuccess(responseData);
    } catch (error) {
        console.error(`Failed to send DELETE request to URL: ${url}`, error);
        if (onError) onError(error);
    }
};
