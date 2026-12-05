# Agenda de Claire

Agenda personal para iPad, en español. Empieza en blanco. Los datos se guardan en el navegador de la instalación, incluido el diario. La primera carga por HTTPS permite abrirla sin conexión después de que Safari guarde los archivos.

## Metas y proyectos

En **Añadir**, elige **Proyecto o meta**. Puedes escribir un hito por línea con su fecha, por ejemplo `2027-02-01 Preparar propuesta`. Los hitos aparecen en el calendario y se agrupan bajo su proyecto en la vista anual. El estado de ánimo se registra en **Reflexión** y puede usarse al organizar el día.

## Instalar

Publica estos archivos en la raíz de un sitio estático HTTPS, por ejemplo GitHub Pages. Abre el enlace en Safari en el iPad, toca **Compartir**, **Añadir a pantalla de inicio** y **Añadir**. Activa **Abrir como app web** si aparece.

## Integraciones

- Google Calendar abre un formulario con los datos del evento. Claire configura la notificación indicada y guarda en su cuenta. Los cambios posteriores de la agenda local no actualizan un evento que ya se guardó en Google.
- El acceso a YouVersion abre el versículo del día y ofrece un enlace a la Biblia RVR1960. Mostrar automáticamente el texto de esa versión dentro de la agenda requiere registrar la app y obtener acceso a esa traducción en YouVersion Platform.
- El asistente funciona en el dispositivo con preguntas y reglas de horario. Usa el estado de ánimo opcional para sugerir pausas. No consulta las notas del diario.

## Desarrollo

Sirve la carpeta desde localhost y abre la raíz. No hay dependencias de compilación. Incrementa la versión en sw.js al cambiar los archivos de la agenda.
