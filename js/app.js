/**
 * Punto de entrada principal de la aplicación web.
 * Inicializa la capa de persistencia SQLite + IndexedDB y arranca el Controlador MVC.
 */
document.addEventListener('DOMContentLoaded', async () => {
    const pantallaCarga = document.getElementById('pantalla-carga');

    try {
        await DatabaseManager.inicializar();
        Controlador.iniciar();
        pantallaCarga.classList.add('hidden');
    } catch (error) {
        console.error('Error crítico al iniciar la aplicación:', error);
        pantallaCarga.innerHTML = `
            <div class="loader-card" style="border-top: 4px solid #ef4444;">
                <h2 style="color: #dc2626;">Error de Inicialización</h2>
                <p style="margin-bottom: 1rem;">${error.message}</p>
                <button onclick="location.reload()" class="btn btn-primary">Reintentar</button>
            </div>
        `;
    }
});
