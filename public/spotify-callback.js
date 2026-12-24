const params = new URLSearchParams(location.search);
history.replaceState(null, "", location.pathname);
if (window.opener && params.has("state")) {
  window.opener.postMessage(
    {
      type: "bbb:spotify",
      state: params.get("state"),
      code: params.get("code"),
    },
    location.origin,
  );
}
