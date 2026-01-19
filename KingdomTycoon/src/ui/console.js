(function () {
    const input = document.getElementById('consoleInput');
    const runBtn = document.getElementById('consoleRunBtn');
    const list = document.getElementById('consoleOutputList');
    function push(text) {
        const li = document.createElement('li');
        li.textContent = text;
        list.prepend(li);
    }
    function run() {
        const cmd = input.value.trim();
        if (!cmd) return;
        window.electronAPI.sendConsoleCommand(cmd);
        input.value = '';
    }
    runBtn.addEventListener('click', run);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
    window.electronAPI.onConsoleResult((lines) => {
        if (Array.isArray(lines)) {
            for (const line of lines) { push(line); }
        } else if (typeof lines === 'string') {
            push(lines);
        }
    });
})();
