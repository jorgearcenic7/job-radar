# ADR 0007: Bolsas de empleo remoto con lectura parcial

## Status

Accepted

## Context

El radar solo leía webs de empleo de empresas concretas. Para trabajo remoto desde
España hay cientos de empresas que nadie va a registrar una a una. Algunas bolsas
ofrecen una API pública y gratuita con permiso para mostrar sus ofertas.

Sus catálogos tienen decenas de miles de ofertas. Leerlos enteros llenaría la base
gratuita con puestos que no interesan y gastaría peticiones ajenas.

## Decision

**Himalayas y Jobicy.** Las dos permiten mostrar sus ofertas en una aplicación
propia si se enlaza su página y se cita la fuente. Se descartan Remotive, que no
permite pasarlas a otros sitios, y las que obligan a leer HTML.

**Lectura parcial.** Himalayas se consulta por puesto, para España y sin sénior;
Jobicy, por sector. Se guardan solo las familias que clasifica el radar.

**Cierre por antigüedad.** El cierre habitual compara con el listado completo, que
aquí no existe. Una oferta se cierra tras `STALE_AFTER_DAYS` sin verse, cuando la
web ya no la muestra. `job_board` separa los dos comportamientos.

**La web de la empresa manda.** Si el radar ya sigue a una empresa, se ignora la
copia de la bolsa.

**Opcionales.** Su fallo se registra y no pone la ingesta en rojo.

## Consequences

Positivas:

- llegan ofertas remotas de empresas que no están en el registro;
- añadir otra bolsa es una función de lectura y una entrada.

Trade-offs:

- una oferta cerrada puede seguir visible hasta siete días;
- la calidad depende de la bolsa: puede haber intermediarios;
- los nombres se comparan sin acentos ni signos, así que dos empresas distintas con
  el mismo nombre se confundirían.
