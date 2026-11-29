# Bot de ventas de software

Bot de WhatsApp que escribe a negocios para ofrecerles software. Sirve para **cualquier tipo de negocio**.

## Cómo está organizado

- `contactos.json`: lista de negocios. Cada uno tiene `nombre`, `ciudad`, `telefono` (con 57) y `tipo`.
- `campanas/<tipo>.txt`: el mensaje para ese tipo de negocio. `{nombre}` se reemplaza por el nombre del negocio.
  Ejemplo: un contacto con `"tipo": "taller"` usa `campanas/taller.txt`.
- Para vender a un rubro nuevo: crear `campanas/<rubro>.txt` y agregar sus contactos con ese `tipo`.

## Funcionamiento

- Máximo 6 mensajes por día, de 8 a. m. a 6 p. m., con pausas de 4 a 10 minutos.
- Se salta los números sin WhatsApp y nunca le escribe dos veces al mismo.
- Guarda las respuestas en `respuestas.json` (en Termux: escribir `respuestas`).
- **Se actualiza solo:** cada vez que arranca (y cada 6 horas) descarga los cambios de este repositorio.

## Instalación (una sola vez, en Termux)

```
cd ~ && git clone https://github.com/franyer98/bot-ventas && bash ~/bot-ventas/instalar.sh
```
