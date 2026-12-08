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
