document.querySelector("button").addEventListener("click", async () => {
  const status = document.querySelector("[role=status]");
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    const source = new URL(tab?.url || "");
    if (source.protocol !== "https:" && source.protocol !== "http:")
      throw new Error();
    const destination = new URL(
      "https://folio-semantic-navigator-it27.congenialgenet6.chatgpt.site/",
    );
    destination.searchParams.set("import", source.href);
    destination.hash = "upload-section";
    await chrome.tabs.create({ url: destination.href });
    window.close();
  } catch {
    status.textContent = "Open a web page first, then try again.";
  }
});
