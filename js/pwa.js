'use strict';

(() => {
  const install = $('installapp');
  const update = $('updateapp');
  const status = $('offline-status');
  const help = $('installhelp');
  let pending;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  install.hidden = standalone;
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    pending = event;
    if (!standalone) install.hidden = false;
  });
  window.addEventListener('appinstalled', () => {
    pending = undefined;
    install.hidden = true;
    status.textContent = 'Aplicativo instalado.';
  });
  install.onclick = async () => {
    if (pending) {
      const prompt = pending;
      pending = undefined;
      try {
        await prompt.prompt();
        if ((await prompt.userChoice).outcome === 'accepted') install.hidden = true;
        return;
      } catch {
        // Show the browser's manual installation path.
      }
    }
    const appleMobile = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    help.textContent = !isSecureContext || location.protocol === 'file:'
      ? 'Abra o aplicativo por HTTPS ou localhost para instalar.'
      : appleMobile ? 'No Safari, use Compartilhar e depois Adicionar à Tela de Início.'
        : 'No Chrome ou Edge, abra o menu do navegador e procure Instalar aplicativo ou Adicionar à tela inicial.';
    help.hidden = false;
  };

  if (!('serviceWorker' in navigator) || !isSecureContext || location.protocol === 'file:') {
    status.textContent = 'Abra o aplicativo por HTTPS ou localhost para ativar o modo offline.';
    return;
  }
  navigator.serviceWorker.register('./sw.js', {updateViaCache: 'none'}).then(registration => {
    const showWaiting = () => {
      update.hidden = !registration.waiting;
      if (registration.waiting) status.textContent = 'Uma atualização está disponível.';
    };
    showWaiting();
    registration.addEventListener('updatefound', () => {
      registration.installing?.addEventListener('statechange', showWaiting);
    });
    let reload = false;
    update.onclick = () => {
      if (!registration.waiting || !confirm('Atualizar agora? Salve as alterações em andamento antes de continuar.')) return;
      reload = true;
      registration.waiting.postMessage('activate-update');
    };
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reload) location.reload();
    });
    navigator.serviceWorker.ready.then(() => {
      if (!registration.waiting) status.textContent = 'Disponível para uso offline neste navegador.';
    });
  }).catch(() => {
    status.textContent = 'Não foi possível preparar o uso offline. Reabra o aplicativo online e tente novamente.';
  });
})();
