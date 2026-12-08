# Pruebas de NORVATEX 360 v1.0

Verificación del 8 de diciembre de 2026. Se usaron Node.js 24, Python 3, Playwright y Chromium en Linux con un servidor HTTP local. Las pruebas de navegador abren un perfil temporal y conservan los datos de la vista previa.

## Reproducción

1. Ejecuta **npm test** desde la raíz para comprobar reglas comerciales y datos con Node.js.
2. Inicia el servidor con **python3 -m http.server 3000**.
3. En otra terminal, ejecuta **python3 tests/browser.py** con Playwright para Python y Chromium disponibles. Usa la variable **CHROMIUM** si tu ejecutable de Chromium está en otra ruta y **NORVATEX_URL** si el servidor usa otra URL.

## Resultados observados

| Comprobación | Resultado |
| --- | --- |
| Pruebas de dominio y persistencia | 6 casos aprobados. Verificaron cálculos, rechazo de datos inválidos, deduplicación, conciliación de datos, stock y restricciones de producción. |
| Polyalgodón, 2 rollos de 80 m a S/ 6.50 | El formulario calculó 160 m y S/ 1,040.00. Dos eventos consecutivos de clic generaron solo PED041 y el total de pedidos cambió de 40 a 41. |
| Gabardina, −3 rollos de 60 m | El formulario mostró «La cantidad de rollos debe ser un número entero mayor a cero». El total permaneció en 41 y la prueba de dominio verificó que los datos completos conservaron sus valores anteriores. |
| Persistencia y precio aplicado | Al recargar, el panel mantuvo los 41 pedidos. Después de cambiar el precio del catálogo a S/ 9.00, el pedido anterior conservó S/ 6.50 por metro. |
| Navegación administrativa y filtros | Se visitaron los siete módulos, se filtró el catálogo por nombre sin tilde y se seleccionó noviembre de 2026. El total de ese mes fue 13 pedidos y el gráfico general mostró cinco meses. |
| Portal mayorista y escenario de prueba | Se creó un pedido de dos productos por 130 m y S/ 920.00. Solo apareció para el cliente simulado correspondiente. El escenario empezó con MP001 en 500 kg y cero pedidos. El restablecimiento volvió el total a cero. |
| Producción y movimientos | Se confirmó un pedido, se creó una orden de 80 m y se verificó que el pedido pasó a «En producción». El stock de MP001 siguió en 500 kg hasta registrar una salida manual de 10 kg, que dejó 490 kg. |
| Cartera | Se registró CLI021 con correo y teléfono ficticios y se comprobó que la edición de su razón social se reflejó en la tabla. |
| Vista móvil | Navegación y catálogo verificados con Chromium a 390 × 844 px. El ancho de la página coincidió con el de la ventana. |

## Conciliación de la demostración

| Indicador | Valor inicial |
| --- | ---: |
| Pedidos | 40 |
| Importe de pedidos, excluidos los cancelados | S/ 84,110.00 |
| Recibidos / confirmados | 4 / 4 |
| En producción / listos para entrega | 11 / 7 |
| Entregados / cancelados | 10 / 4 |
| Clientes nuevos / recurrentes | 7 / 13 |
| Inventario disponible | 1,715 kg y 260 unidades |
| Valor del inventario | S/ 39,043.00 |
| Producto más solicitado | Gabardina, 20 rollos |

La cobertura de navegador corresponde a Chromium en escritorio y a su emulación móvil. La publicación en Vercel y GitHub Pages queda pendiente de revisión y despliegue.

## Regresión y automatización de inventario en V1.1

Se ejecutaron **13 pruebas de dominio** con Node.js 24 y la suite funcional de Playwright con Chromium en Linux. La suite funcional usó un perfil temporal y un servidor estático de Python en el puerto 3101. Para repetirla, inicia **python3 -m http.server 3101** y ejecuta **NORVATEX_URL=http://127.0.0.1:3101/ python3 tests/browser.py**. Las pruebas de dominio se ejecutan con **npm test**.

Las pruebas de inventario usan el escenario controlado y los factores ficticios. Para Polyalgodón azul, MP003 comienza con 350 kg físicos y el factor inicial es 0.25 kg/m.

| Caso | Resultado esperado | Resultado obtenido |
| --- | --- | --- |
| Stock suficiente | Confirmar 2 rollos de 80 m, reservar 40 kg de MP003 y dejar 310 kg disponibles sin disminuir el físico. | Dominio y Chromium mostraron 350 kg físicos, 40 kg reservados y 310 kg disponibles. El historial registró cuatro insumos y vinculó el pedido. |
| Stock insuficiente | Rechazar 18 rollos de 80 m e indicar los 10 kg faltantes para MP003. | Chromium mostró «Hilo polyalgodón (faltan 10 kg)», conservó el pedido en «Recibido» y mantuvo 350 kg disponibles. Dominio también comprobó que el alta directa en «Confirmado» no guardó un pedido ni movimientos. |
| Liberación al cancelar | Liberar únicamente materia prima pendiente y conservar lo ya consumido. | Sin consumo, el saldo disponible volvió a 350 kg. Tras fabricar un rollo, la prueba de dominio mostró 330 kg físicos, sin reserva y con el consumo intacto. |
| Prevención de duplicados | Repetir una confirmación, una cancelación o el inicio de producción sin repetir el movimiento. | Chromium observó cuatro reservas, cuatro liberaciones y cuatro consumos para los respectivos pedidos. Dominio comprobó que editar la misma orden de producción no duplicó consumos. |
| Producción parcial y precisión | Consumir solo los rollos asignados y conciliar los decimales y las unidades físicas al cerrar los lotes. | Con un rollo iniciado, MP003 quedó en 330 kg físicos, 20 kg reservados y 310 kg disponibles. Un caso de tres lotes conservó las milésimas y registró tubos en unidades enteras. |
| Indicadores del panel | Mostrar los nuevos saldos sin recargar manualmente el cálculo. | Tras confirmar, Chromium mostró 41.76 kg reservados y 1,628.24 kg disponibles. Dominio concilió además 1,670 kg físicos, 2 unidades reservadas y 248 unidades disponibles. |
| Edición de factores | Conservar las reservas previas y aplicar el factor editado a futuras confirmaciones. | Dominio comprobó 40 kg de consumo para el factor anterior. Chromium cambió el factor a 0.30 kg/m y observó una reserva nueva de 48 kg. |
| Persistencia y compatibilidad | Conservar los saldos al recargar y abrir datos V1.0 sin emitir consumos retroactivos. | Chromium comprobó que el saldo reservado persistió al recargar. Dominio leyó un guardado V1.0 con 40 pedidos y verificó que editar un pedido histórico conservó sus movimientos y saldos. |

La regresión funcional también pasó en catálogo, clientes, portal de pedidos, historial de precios, inventario manual y navegación móvil. Los datasets, estilos y la configuración de Vercel coinciden con los de V1.0. La publicación en Vercel no formó parte de esta ejecución.
