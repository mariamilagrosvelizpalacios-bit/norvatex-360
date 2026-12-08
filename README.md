# NORVATEX 360 · Versión 1.0

Aplicación web de Distribuidora Textil Norvatex para centralizar los pedidos mayoristas de telas por rollo, la cartera de clientes, los saldos de materia prima y el seguimiento de la fabricación tercerizada.

Proyecto académico de la Maestría en Inteligencia Artificial para la Gestión de la Universidad Nacional Mayor de San Marcos. La interfaz mantiene visible la indicación «Prototipo académico – Datos ficticios».

## Funcionalidades

- **Panel de gestión.** Indicadores de pedidos, importe en PEN, clientes e inventario. Incluye actividad mensual, distribución por estado, seguimiento reciente y clasificación de productos por número de rollos. Los filtros afectan las métricas de pedidos. Clientes e inventario muestran las cifras generales del escenario.
- **Catálogo y portal mayorista.** Diez telas con ilustraciones locales, colores, búsqueda y filtros. El administrador edita precios y metros de referencia. El cliente simulado registra solicitudes y consulta el estado de los pedidos del perfil seleccionado.
- **Pedidos.** Registro de varias líneas y cálculo inmediato. Cada línea conserva producto, color, diseño, rollos, metros por rollo y precio aplicado. El administrador actualiza estado, entrega estimada y observaciones. Los importes del panel y la clasificación excluyen los cancelados. Los pendientes son los recibidos más los confirmados.
- **Clientes.** Registro, edición, búsqueda y consulta del historial por cliente.
- **Inventario.** Saldos, mínimos, costos de referencia, valoración, fichas técnicas y registro manual de entradas y salidas.
- **Producción.** Órdenes vinculadas a líneas del pedido y a proveedores. El sistema deriva metros a partir de los rollos asignados y bloquea asignaciones superiores al pedido. Al pasar una orden a «En fabricación», un pedido confirmado pasa a «En producción». El administrador actualiza la entrega una vez que cierra las órdenes activas.

### Cálculo de importes

- Metros por línea = rollos × metros por rollo.
- Subtotal en PEN = metros de la línea × precio por metro, redondeado a dos decimales.
- Total del pedido = suma en céntimos de los subtotales.

## Ejecución local

Desde la raíz del repositorio, con Python 3 instalado:

```sh
python3 -m http.server 3000
```

Abre **http://localhost:3000/**. Usa un servidor HTTP para que el navegador cargue los módulos ES y los JSON. La aplicación no necesita compilación, API, credenciales ni paquetes de ejecución.

El selector superior cambia entre administración y portal. En **Configuración** puedes activar «Prueba · Inventario inicial controlado» para comenzar con cero pedidos, cero órdenes y cero movimientos. Cada escenario se conserva por separado en LocalStorage. «Restablecer» restaura los datos del escenario activo después de confirmar.

## Tecnologías y estructura

HTML5, CSS3, módulos ES de JavaScript y LocalStorage. Los gráficos se generan con SVG y CSS a partir de los datos del escenario.

| Ruta | Responsabilidad |
| --- | --- |
| index.html, styles.css | Estructura de la aplicación y estilos adaptables |
| app.js | Navegación, acciones, formularios y coordinación de módulos |
| modules/domain.js | Cálculos, validaciones y reglas comerciales |
| modules/repository.js | Carga de datos, lectura, transacciones locales y restablecimiento |
| modules/views.js, forms.js, ui.js | Vistas, gráficos, formularios y controles de interfaz |
| data/ | Datos iniciales en ocho archivos JSON |
| assets/ | Marca del prototipo, ilustraciones textiles del catálogo y textura del panel |
| tests/ | Pruebas de lógica y de navegador |
| PRUEBAS.md | Procedimiento y resultados |
| vercel.json, .nojekyll | Configuración de publicación estática |

### Datos ficticios

La demostración incluye 10 productos, 10 materias primas, 10 fichas técnicas, 20 clientes, 40 pedidos, 5 proveedores, 20 órdenes de producción y 20 movimientos. Los pedidos fechados entre julio y noviembre de 2026 cubren los seis estados. Los teléfonos usan la serie no operativa 000-000-XXX y los correos el dominio reservado .invalid. Las fichas técnicas almacenan consumos por metro o rollo, con variantes de color donde corresponden. Los productos importados se incluyen como escenarios hipotéticos de fabricación.

### Referencias comerciales orientativas

- [Gamarra Goldtex](https://www.gamarragoldtex.com/)
- [Telas E&M](https://telaseym.com/)
- [Deco Textiles · Tela gabardina por metro](https://decotextiles.com.pe/producto/tela-gabardina-por-metro/)

Los precios, costos, consumos e inventarios son supuestos académicos. Las referencias aportan contexto comercial y no se utilizaron como cotizaciones individuales verificadas ni como especificaciones reales de fabricación.

## Limitaciones y evolución

LocalStorage conserva una copia por origen y navegador. Cambiar de navegador, dispositivo u origen crea un entorno de datos independiente. El selector de perfiles simula el portal sin autenticación, permisos reales ni sincronización entre usuarios. Las fechas estimadas del portal se proponen a 14 días de la solicitud. Las fichas técnicas son informativas. El cálculo de requerimientos, la reserva de stock y las alertas al confirmar pedidos se reservan para una versión posterior. No hay integración con WhatsApp, pagos ni agente de IA.

La separación entre dominio, repositorio y vistas permite incorporar Supabase mediante un adaptador asíncrono y un backend con autenticación y políticas de acceso. Una futura integración con NorvaAI podrá invocar servicios de aplicación que reutilicen las validaciones del dominio y respeten los permisos del backend.

## Publicación

### Vercel

Importa el repositorio en Vercel. Selecciona el preset **Other** y deja como raíz la carpeta que contiene index.html y vercel.json. Usa la configuración incluida, con publicación estática desde la raíz y sin comando de compilación. Tras el despliegue accede a la URL del proyecto.

### GitHub Pages

En **Settings → Pages**, selecciona **Deploy from a branch**, la rama de publicación y **/ (root)**. Guarda la configuración. Los recursos y datos usan rutas relativas y la navegación usa fragmentos, por lo que el sitio puede ejecutarse bajo /norvatex-360/.

### Guardar cambios en GitHub

Desde la raíz, revisa el estado, crea el commit y sube la rama actual:

```sh
git status --short --branch
git add .nojekyll README.md PRUEBAS.md index.html styles.css app.js modules data assets tests package.json vercel.json
git commit -m "Implementa Norvatex 360 v1.0"
git push -u origin HEAD
```

Si la rama de trabajo es distinta de main, abre un pull request hacia main y revísalo antes de fusionar.

## Pruebas

Ejecuta npm test para la lógica de dominio. Consulta [PRUEBAS.md](./PRUEBAS.md) para reproducir la prueba de navegador y revisar los resultados.
