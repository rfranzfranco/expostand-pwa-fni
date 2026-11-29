# PRD: ExpoStand PWA

> **Proyecto:** ExpoStand PWA — Plataforma para Ferias de Proyectos Universitarios (FNI)  
> **Tipo:** Documento de Requerimientos de Producto (PRD) — Versión MVP v1.0  
> **Enfoque:** Especificación funcional (*qué* resuelve el producto y *quién* lo usa) para un equipo de 7 integrantes.

---

## 1. Problema

Durante las ferias científicas, tecnológicas y exposiciones de proyectos universitarios (como las realizadas en los pabellones de la Facultad Nacional de Ingeniería), la alta concentración de asistentes satura o deja sin cobertura la red Wi-Fi y los datos móviles. Como consecuencia, los visitantes no pueden abrir las fichas digitales de los stands mediante códigos QR ni emitir votos, y los jurados terminan recurriendo a planillas en papel que retrasan el conteo final y la entrega de resultados.

---

## 2. Usuarios

### Usuario Principal
- **Visitante Universitario / Asistente a la Feria:** Estudiantes, docentes y público general que recorren los stands de la feria.
- **Situación actual sin la app:** Reciben trípticos impresos que se pierden o escanean códigos QR que apuntan a formularios web convencionales incapaces de cargar cuando cae la señal. Tampoco tienen un historial propio de los proyectos que visitaron ni se enteran a tiempo de los ganadores cuando termina el evento.

### Usuarios Secundarios
- **Jurado Evaluador:** Docentes o invitados encargados de calificar técnicamente los proyectos asignados según una rúbrica oficial.
  - *Situación actual sin la app:* Llenan hojas impresas apoyadas en portapapeles, deben caminar hasta la mesa central para entregarlas y suman los puntajes manualmente, lo que genera errores de transcripción y demoras.
- **Comité Organizador / Administrador:** Responsables de coordinar los stands, validar el conteo oficial y cerrar la feria.
  - *Situación actual sin la app:* Transcriben actas físicas a hojas de cálculo, consolidan votos a mano y anuncian los resultados por micrófono sin alcanzar a quienes ya abandonaron el salón.

---

## 3. Flujo del Usuario Principal (5–7 pasos)

### Flujo del Visitante / Asistente (6 pasos)
1. **Ingreso inmediato por QR o enlace:** El visitante escanea el QR general de la feria (o de un stand) desde su navegador móvil y accede al catálogo sin pasar por una tienda de aplicaciones; opcionalmente instala la app en su pantalla de inicio.
2. **Exploración o escaneo de stand:** Busca un proyecto en el directorio o escanea el código QR del stand frente a él (con opción de ingresar el código corto manualmente).
3. **Consulta y guardado:** Revisa la descripción, integrantes, categoría, póster y horario de exposición del proyecto; puede marcarlo como favorito o compartir su enlace directo con otros compañeros.
4. **Voto y comentario (con o sin conexión):** Emite su voto de "Favorito del Público" y un breve comentario; si en ese momento no hay señal, la acción queda registrada como *pendiente de envío* sin bloquear su recorrido.
5. **Continuidad del recorrido y envío automático:** Sigue consultando proyectos previamente visitados y sus favoritos sin internet; al recuperar la conexión, su voto pendiente se envía automáticamente.
6. **Recepción de resultados:** Si activó los avisos del evento, recibe una notificación en su dispositivo cuando el Comité cierra la votación y publica el podio de ganadores.

### Flujos de Usuarios Secundarios

#### Flujo del Jurado Evaluador (5 pasos)
1. **Acceso autenticado:** Inicia sesión con sus credenciales de jurado antes de comenzar el recorrido (requiere conexión en ese momento).
2. **Selección del stand a evaluar:** Escanea el QR del proyecto asignado o lo selecciona desde su lista de stands pendientes.
3. **Calificación por rúbrica (offline-ready):** Asigna puntajes en los criterios definidos (Innovación, Funcionalidad, Presentación e Impacto) y añade observaciones; si no hay señal en el pabellón, la evaluación se resguarda en el dispositivo.
4. **Confirmación de sincronización:** Al volver a una zona con conectividad, las evaluaciones guardadas pasan automáticamente de estado *Pendiente* a *Sincronizado*.
5. **Control de avance:** Consulta en todo momento qué stands ya calificó y cuáles le faltan por evaluar.

#### Flujo del Comité Organizador / Administrador (4 pasos)
1. **Ingreso al panel interno:** Accede al panel de administración con cuenta de organizador.
2. **Supervisión en vivo:** Revisa la cantidad de votos del público y evaluaciones de jurados recibidas, además del tablero de posiciones en tiempo real.
3. **Cierre oficial de la feria:** Ejecuta la acción crítica de *Cerrar Votación y Consolidar Acta* (disponible únicamente con conexión activa y confirmada en servidor para evitar inconsistencias).
4. **Difusión de ganadores:** Dispara el aviso oficial de resultados para que llegue a todos los asistentes y jurados suscritos.

---

## 4. Modelo de Datos

### `EventoFeria`
- `id`: Identificador único del evento
- `nombre`: Nombre de la feria (ej. *Feria Tecnológica FNI 2026*)
- `estado`: `activo` | `cerrado`
- `fechaCierre`: Marca de tiempo del cierre oficial (nulo mientras esté activo)

### `StandProyecto`
- `code`: Código único corto del stand (ej. `ST-01`)
- `nombreProyecto`: Título del proyecto
- `categoria`: Área temática (ej. *Desarrollo Web*, *IoT*, *IA*, *Redes*)
- `integrantes`: Lista de nombres de los estudiantes expositores
- `resumen`: Descripción clara del proyecto y problema que resuelve
- `ubicacion`: Pabellón o número de mesa
- `horarioExposicion`: Bloque horario de presentación
- `posterUrl`: Imagen o póster representativo del stand

### `VotoVisitante`
- `clientSubmissionId`: Identificador único generado en el dispositivo para evitar duplicados
- `standCode`: Código del stand votado
- `deviceAlias`: Identificador anónimo del navegador/dispositivo votante
- `calificacion`: Valoración numérica (1 a 5 estrellas) o voto directo
- `comentario`: Reseña breve opcional del visitante
- `estadoSincronizacion`: `pendiente` | `sincronizado` | `rechazado`
- `creadoEn`: Fecha y hora de registro en el dispositivo

### `EvaluacionJurado`
- `clientSubmissionId`: Identificador único generado en el dispositivo
- `standCode`: Código del stand evaluado
- `juradoId`: Identificador del jurado autenticado
- `criterios`: Puntajes individuales (*innovacion*, *funcionalidad*, *presentacion*, *impacto*)
- `puntajeTotal`: Suma ponderada calculada
- `observaciones`: Retroalimentación técnica del jurado
- `estadoSincronizacion`: `pendiente` | `sincronizado` | `rechazado`
- `creadoEn`: Fecha y hora de evaluación

### `UsuarioRol`
- `id`: Identificador del usuario
- `nombre`: Nombre completo
- `usuario`: Credencial de acceso (solo para `jurado` y `admin`)
- `rol`: `visitante` | `jurado` | `admin`

### `SuscripcionAviso`
- `id`: Identificador de suscripción
- `endpoint`: Dirección de entrega del servicio de notificaciones del navegador
- `clavesCifrado`: Claves públicas de cifrado de la suscripción del dispositivo
- `rolAsociado`: `visitante` | `jurado` | `admin`
- `creadoEn`: Fecha de registro

---

## 5. Roles & Permisos

| Capacidad / Vista | Visitante (Anónimo) | Jurado Evaluador | Administrador / Comité |
| :--- | :---: | :---: | :---: |
| Ver directorio de stands, horarios y ranking | Sí (lectura) | Sí (lectura) | Sí (lectura) |
| Guardar favoritos y compartir stands | Sí | Sí | Sí |
| Emitir voto del público (1 por stand) | Sí (offline/online) | No | No |
| Llenar rúbrica oficial de evaluación | No | Sí (offline/online) | No |
| Ver lista de evaluaciones enviadas por otros | No (solo ranking) | Solo sus propias evaluaciones | Sí (consolidadas) |
| Cerrar oficialmente la votación del evento | No | No | Sí (solo en línea) |
| Enviar aviso masivo de ganadores | No | No | Sí (solo en línea) |
| Abrir Inspector PWA (vista de demostración) | Sí | Sí | Sí |

---

## 6. Panel de Administración

### Panel de Operaciones del Comité Organizador
Funciones disponibles exclusivamente para el rol `admin`:
- Visualizar el resumen de stands, total de votos del público sincronizados y total de evaluaciones de jurados recibidas.
- Consultar el ranking combinado en vivo (puntaje promedio de jurado + votos del público).
- Cambiar el estado de la feria de `activo` a `cerrado` mediante una acción crítica en línea (bloquea nuevos votos y evaluaciones tras el cierre).
- Emitir un aviso general (Push) con los ganadores o comunicados urgentes de la feria.

### Vista Complementaria: Inspector PWA (para la Defensa Académica)
Módulo de apoyo accesible desde la aplicación para que el equipo muestre durante la exposición:
- Estado actual de conexión (*Online / Offline*) y estado del Service Worker instalado.
- Registro de operaciones pendientes guardadas localmente esperando sincronización.
- Espacio aproximado utilizado en caché local y botón manual para forzar sincronización o activar avisos.

---

## 7. MVP (v1.0)

### Incluye (v1.0)
- Catálogo inicial precargado con 8–10 stands representativos y cronograma de charlas de la feria.
- Acceso directo mediante enlace o código QR, con instalación propia en escritorio y móvil.
- Lector QR mediante cámara del dispositivo con ingreso manual de código como respaldo.
- Ficha detallada de cada stand con favoritos locales y opción nativa para compartir enlace.
- Votación de visitantes y rúbrica de jurados con funcionamiento sin conexión, cola de pendientes y envío automático al reconectar.
- Ranking actualizado en vivo con respaldo de última lectura cuando no hay red.
- Cierre oficial de votación protegido exclusivamente en modo en línea.
- Notificaciones en tiempo real de cierre y publicación de resultados incluso con la app cerrada.
- Vista integrada de Inspector PWA para demostrar la arquitectura en aula.

### No Incluye (v2.0)
- Registro masivo de estudiantes con inicio de sesión social (Google/OAuth) o recuperación de contraseña por correo.
- Carga de videos demostrativos pesados o transmisiones en vivo por stand.
- Chat en tiempo real entre visitantes y expositores.
- Generación y firma digital de certificados en PDF desde la plataforma.
- Gestión simultánea de múltiples ferias históricas o pasarelas de pago.

---

## 8. Branding

- **Nombre completo:** `ExpoStand PWA — Feria de Proyectos FNI`
- **Nombre corto (bajo el ícono):** `ExpoStand`
- **Tono y personalidad:** Institucional universitario, tecnológico, claro, ágil y confiable incluso en entornos sin señal.
- **Paleta de colores:**
  - Primario (Identidad / Barra superior): **Azul Institucional** `#1E40AF`
  - Secundario (Acentos tecnológicos / Jurado): **Violeta Innovación** `#6D28D9`
  - Estado Sincronizado / Éxito: **Verde Esmeralda** `#0D9488`
  - Estado Pendiente Offline / Advertencia: **Ámbar** `#D97706`
  - Estado Cerrado / Error crítico: **Rojo** `#DC2626`
  - Fondo y Superficie: **Gris Hielo** `#F8FAFC` / **Blanco** `#FFFFFF`
  - Tipografía principal: **Azul Pizarra Oscuro** `#0F172A`
