const express = require("express");
const axios = require("axios");
const { MongoClient } = require("mongodb");
require("dotenv").config();

const app = express();

app.use(express.json());


// ============================================================
// CONFIGURACIÓN
// ============================================================

const VERIFY_TOKEN =
    process.env.VERIFY_TOKEN || "cineclasico";

const PAGE_ACCESS_TOKEN =
    process.env.PAGE_ACCESS_TOKEN;

const MONGODB_URI =
    process.env.MONGODB_URI;

const DB_NAME =
    process.env.MONGODB_DB_NAME || "cine_clasico";

const PORT =
    process.env.PORT || 3000;


// ============================================================
// VALIDAR VARIABLES DE ENTORNO
// ============================================================

if (!MONGODB_URI) {

    console.error(
        "❌ ERROR: Falta la variable MONGODB_URI"
    );

    process.exit(1);
}

if (!PAGE_ACCESS_TOKEN) {

    console.error(
        "❌ ERROR: Falta la variable PAGE_ACCESS_TOKEN"
    );

    process.exit(1);
}


// ============================================================
// VARIABLES MONGODB
// ============================================================

let db;
let usuariosCollection;

const mongoClient =
    new MongoClient(MONGODB_URI);


// ============================================================
// CONECTAR MONGODB
// ============================================================

async function conectarMongoDB() {

    try {

        console.log("🔄 Conectando a MongoDB...");

        await mongoClient.connect();

        db =
            mongoClient.db(DB_NAME);

        usuariosCollection =
            db.collection("usuarios");

        console.log(
            "✅ Conectado correctamente a MongoDB"
        );

        console.log(
            `🗄️ Base de datos: ${DB_NAME}`
        );

        console.log(
            "📁 Colección: usuarios"
        );


        // --------------------------------------------------------
        // CREAR ÍNDICE
        // --------------------------------------------------------

        await usuariosCollection.createIndex(
            {
                messengerId: 1
            },
            {
                unique: true
            }
        );

        console.log(
            "✅ Índice messengerId preparado"
        );


        // --------------------------------------------------------
        // MOSTRAR COLECCIONES
        // --------------------------------------------------------

        const colecciones =
            await db
                .listCollections()
                .toArray();

        console.log(
            "📂 Colecciones:",
            colecciones.map(
                coleccion => coleccion.name
            )
        );


        // --------------------------------------------------------
        // CONTAR USUARIOS
        // --------------------------------------------------------

        const cantidadUsuarios =
            await usuariosCollection
                .countDocuments();

        console.log(
            `👥 Usuarios actualmente registrados: ${cantidadUsuarios}`
        );

        console.log(
            "✅ Colección de usuarios preparada"
        );

    } catch (error) {

        console.error(
            "❌ Error conectando a MongoDB:"
        );

        console.error(error);

        process.exit(1);
    }
}


// ============================================================
// OBTENER O CREAR USUARIO
// ============================================================

async function obtenerUsuario(messengerId) {

    try {

        console.log(
            `🔎 Buscando usuario: ${messengerId}`
        );


        // --------------------------------------------------------
        // BUSCAR USUARIO
        // --------------------------------------------------------

        let usuario =
            await usuariosCollection.findOne({
                messengerId: messengerId
            });


        // ========================================================
        // USUARIO NUEVO
        // ========================================================

        if (!usuario) {

            console.log(
                "👤 Usuario no encontrado. Creando usuario..."
            );


            const nuevoUsuario = {

                messengerId: messengerId,

                nombre: null,

                peliculasFavoritas: [],

                directoresFavoritos: [],

                actoresFavoritos: [],

                generosFavoritos: [],

                historial: [],

                fechaRegistro: new Date(),

                ultimaInteraccion: new Date()
            };


            const resultado =
                await usuariosCollection.insertOne(
                    nuevoUsuario
                );


            console.log(
                "✅ INSERT ejecutado correctamente"
            );

            console.log(
                `🆔 MongoDB ID: ${resultado.insertedId}`
            );


            // ----------------------------------------------------
            // COMPROBAR INSERT
            // ----------------------------------------------------

            usuario =
                await usuariosCollection.findOne({
                    _id: resultado.insertedId
                });


            if (!usuario) {

                throw new Error(
                    "El usuario fue insertado pero no pudo recuperarse."
                );
            }


            console.log(
                "✅ Usuario recuperado después del INSERT"
            );

        }


        // ========================================================
        // USUARIO EXISTENTE
        // ========================================================

        else {

            console.log(
                `👤 Usuario reconocido: ${messengerId}`
            );


            const resultado =
                await usuariosCollection.updateOne(

                    {
                        messengerId: messengerId
                    },

                    {
                        $set: {
                            ultimaInteraccion:
                                new Date()
                        }
                    }
                );


            console.log(
                `🔄 Usuario actualizado. Documentos modificados: ${resultado.modifiedCount}`
            );


            usuario =
                await usuariosCollection.findOne({
                    messengerId: messengerId
                });
        }


        // ========================================================
        // VERIFICACIÓN FINAL
        // ========================================================

        const usuarioComprobado =
            await usuariosCollection.findOne({
                messengerId: messengerId
            });


        if (!usuarioComprobado) {

            throw new Error(
                "MongoDB no encontró al usuario después de la operación."
            );
        }


        console.log(
            "✅ VERIFICACIÓN FINAL: Usuario existe en MongoDB"
        );


        return usuarioComprobado;

    } catch (error) {

        console.error(
            "❌ Error en obtenerUsuario:"
        );

        console.error(error);

        throw error;
    }
}


// ============================================================
// GUARDAR HISTORIAL
// ============================================================

async function guardarInteraccion(
    messengerId,
    mensajeUsuario,
    respuestaBot
) {

    try {

        console.log(
            `💾 Guardando interacción de ${messengerId}...`
        );


        const resultado =
            await usuariosCollection.updateOne(

                {
                    messengerId: messengerId
                },

                {

                    $push: {

                        historial: {

                            usuario: mensajeUsuario,

                            bot: respuestaBot,

                            fecha: new Date()
                        }
                    },

                    $set: {

                        ultimaInteraccion:
                            new Date()
                    }
                }
            );


        console.log(
            `📊 Documentos encontrados: ${resultado.matchedCount}`
        );

        console.log(
            `📊 Documentos modificados: ${resultado.modifiedCount}`
        );


        if (resultado.matchedCount === 0) {

            throw new Error(
                "No se encontró el usuario para guardar la interacción."
            );
        }


        if (resultado.modifiedCount > 0) {

            console.log(
                "💾 Interacción guardada correctamente"
            );

        } else {

            console.warn(
                "⚠️ MongoDB encontró el usuario pero no modificó el documento."
            );
        }


        // --------------------------------------------------------
        // RECUPERAR DOCUMENTO
        // --------------------------------------------------------

        const usuarioActualizado =
            await usuariosCollection.findOne({
                messengerId: messengerId
            });


        if (!usuarioActualizado) {

            throw new Error(
                "No se pudo recuperar el usuario después de guardar."
            );
        }


        console.log(
            `📚 Historial actual: ${
                usuarioActualizado.historial?.length || 0
            } mensajes`
        );


        return usuarioActualizado;

    } catch (error) {

        console.error(
            "❌ Error guardando historial:"
        );

        console.error(error);

        throw error;
    }
}


// ============================================================
// FUNCIÓN DEL CHATBOT
// ============================================================

function obtenerRespuesta(texto, usuario) {

    const textoLimpio =
        texto
            .toLowerCase()
            .trim()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");


    const respuestas = {


        // ========================================================
        // SALUDO
        // ========================================================

        "hola":
`🎬 Bienvenid@ al Chatbot de Cine Clásico

Puedes consultar por cualquiera de estas opciones:

• Películas: Casablanca, Psicosis, Ciudadano Kane, Vértigo, Metrópolis, El Mago de Oz, 12 Hombres en Pugna, Cantando bajo la lluvia, Lo que el viento se llevó

• Directores: Hitchcock, Kubrick, Billy Wilder, Kurosawa

• Actores: Audrey Hepburn, Marilyn Monroe, Humphrey Bogart

• Extras: Escribe "recomiendame" o "frases"`,



        // ========================================================
        // PELÍCULAS
        // ========================================================

        "casablanca":
`🎬 Casablanca (1942)
👤 Director: Michael Curtiz
🎭 Reparto: Humphrey Bogart, Ingrid Bergman

📖 ¿De qué trata?
Durante la Segunda Guerra Mundial, Rick Blaine, dueño de un club nocturno en Marruecos, debe decidir entre mantener su neutralidad o ayudar a su antiguo amor (Ilsa) y a su esposo a escapar de los nazis.

💡 Dato curioso: La famosa frase "Tócala de nuevo, Sam" nunca se dice así en la película.`,


        "psicosis":
`🎬 Psicosis (1960)
👤 Director: Alfred Hitchcock
🎭 Reparto: Anthony Perkins, Janet Leigh

📖 ¿De qué trata?
Marion Crane huye tras robar dinero de su empresa y se hospeda en el solitario Bates Motel, atendido por el tímido Norman Bates y bajo la sombra de su dominante madre.

💡 Dato curioso: El famoso sonido del apuñalamiento de la ducha se consiguió clavando un cuchillo en un melón.`,


        "ciudadano kane":
`🎬 Ciudadano Kane (1941)
👤 Director: Orson Welles
🎭 Reparto: Orson Welles, Joseph Cotten

📖 ¿De qué trata?
Un grupo de periodistas investiga la vida del magnate de la prensa Charles Foster Kane para descubrir el significado de su última palabra: "Rosebud".`,



        "vertigo":
`🎬 Vértigo / De entre los muertos (1958)
👤 Director: Alfred Hitchcock
🎭 Reparto: James Stewart, Kim Novak

📖 ¿De qué trata?
John "Scottie" Ferguson, un detective retirado que sufre de acrofobia, es contratado para vigilar a la esposa de un amigo.`,



        "metropolis":
`🎬 Metrópolis (1927)
👤 Director: Fritz Lang
🎭 Reparto: Gustav Fröhlich, Brigitte Helm

📖 ¿De qué trata?
En una distopía futurista dividida entre ricos y obreros, el hijo del gobernante se enamora de una líder obrera y busca reconciliar ambas clases.`,



        "el mago de oz":
`🎬 El Mago de Oz (1939)
👤 Director: Victor Fleming
🎭 Reparto: Judy Garland, Frank Morgan

📖 ¿De qué trata?
Dorothy es transportada por un tornado desde Kansas hasta la fantástica tierra de Oz.`,



        "12 hombres en pugna":
`🎬 12 Hombres en Pugna (1957)
👤 Director: Sidney Lumet
🎭 Reparto: Henry Fonda, Lee J. Cobb

📖 ¿De qué trata?
Un jurado de 12 hombres debe decidir si un joven es culpable de homicidio.`,



        "cantando bajo la lluvia":
`🎬 Cantando bajo la lluvia (1952)
👤 Directores: Gene Kelly, Stanley Donen
🎭 Reparto: Gene Kelly, Debbie Reynolds

📖 ¿De qué trata?
Muestra el caótico paso del cine mudo al cine sonoro en Hollywood.`,



        "lo que el viento se llevo":
`🎬 Lo que el viento se llevó (1939)
👤 Director: Victor Fleming
🎭 Reparto: Vivien Leigh, Clark Gable

📖 ¿De qué trata?
Narra la supervivencia y vida amorosa de Scarlett O'Hara durante la Guerra Civil estadounidense.`,



        // ========================================================
        // DIRECTORES
        // ========================================================

        "hitchcock":
`🎥 Alfred Hitchcock

Conocido como "El Maestro del Suspenso".

Dirigió Psicosis, Vértigo, La ventana indiscreta y Los pájaros.`,


        "kubrick":
`🎥 Stanley Kubrick

Director perfeccionista conocido por 2001: Odisea del espacio, La naranja mecánica y El resplandor.`,


        "billy wilder":
`🎥 Billy Wilder

Director de Sunset Boulevard, Algunos prefieren quemarlo y El apartamento.`,


        "kurosawa":
`🎥 Akira Kurosawa

Maestro del cine japonés. Dirigió Los siete samuráis y Rashomon.`,



        // ========================================================
        // ACTORES
        // ========================================================

        "audrey hepburn":
`🌟 Audrey Hepburn

Ícono del cine y la moda.

Protagonizó Desayuno con diamantes, Roman Holiday y Sabrina.`,


        "marilyn monroe":
`🌟 Marilyn Monroe

Una de las grandes estrellas de Hollywood de los años 50.

Destacó en Algunos prefieren quemarlo y La tentación vive arriba.`,


        "humphrey bogart":
`🌟 Humphrey Bogart

Símbolo del cine negro.

Protagonizó Casablanca, El halcón maltés y La reina de África.`,



        // ========================================================
        // EXTRAS
        // ========================================================

        "recomiendame":
`🍿 Recomendación especial:

"Sunset Boulevard" (1950) de Billy Wilder.

Una visión oscura y brillante sobre la decadencia de la era dorada de Hollywood.`,


        "frases":
`💬 "Frankly, my dear, I don't give a damn" — Lo que el viento se llevó.

💬 "Presiento que este es el comienzo de una hermosa amistad" — Casablanca.`
    };


    // ========================================================
    // PERSONALIZACIÓN
    // ========================================================

    if (
        textoLimpio.includes("hola") &&
        usuario &&
        usuario.nombre
    ) {

        return `🎬 ¡Hola nuevamente, ${usuario.nombre}!

Qué gusto volver a verte en Cine Clásico. 🍿

Puedes preguntarme por una película, director o actor.`;
    }


    // ========================================================
    // BUSCAR PELÍCULAS / DIRECTORES / ACTORES
    // ========================================================

    const clavesEspecificas =
        Object.keys(respuestas)
            .filter(
                clave => clave !== "hola"
            );


    for (const clave of clavesEspecificas) {

        const claveLimpia =
            clave
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "");


        if (
            textoLimpio.includes(
                claveLimpia
            )
        ) {

            return respuestas[clave];
        }
    }


    // ========================================================
    // SALUDOS
    // ========================================================

    if (
        textoLimpio.includes("hola") ||
        textoLimpio.includes("buenas") ||
        textoLimpio.includes("inicio")
    ) {

        return respuestas["hola"];
    }


    // ========================================================
    // RESPUESTA POR DEFECTO
    // ========================================================

    return `No encontré esa película o director.

Intenta escribir:

🎬 Casablanca
🎬 Psicosis
🎬 Metrópolis
🎬 Vértigo
🎥 Hitchcock
🌟 Audrey Hepburn
🍿 recomiendame`;
}


// ============================================================
// WEBHOOK GET - VERIFICACIÓN META
// ============================================================

app.get("/webhook", (req, res) => {

    const mode =
        req.query["hub.mode"];

    const token =
        req.query["hub.verify_token"];

    const challenge =
        req.query["hub.challenge"];


    if (
        mode === "subscribe" &&
        token === VERIFY_TOKEN
    ) {

        console.log(
            "✅ WEBHOOK_VERIFICADO CON ÉXITO"
        );

        return res
            .status(200)
            .send(String(challenge));
    }


    console.log(
        "❌ Error verificando webhook"
    );

    return res.sendStatus(403);
});


// ============================================================
// WEBHOOK POST - MENSAJES DE MESSENGER
// ============================================================

app.post("/webhook", async (req, res) => {

    const body = req.body;


    if (body.object !== "page") {

        return res.sendStatus(404);
    }


    // --------------------------------------------------------
    // RESPONDER INMEDIATAMENTE A META
    // --------------------------------------------------------

    res.status(200).send("EVENT_RECEIVED");


    try {

        for (
            const entry of body.entry || []
        ) {

            for (
                const event of entry.messaging || []
            ) {

                // ------------------------------------------------
                // IGNORAR EVENTOS SIN TEXTO
                // ------------------------------------------------

                if (
                    !event.message ||
                    !event.message.text
                ) {

                    continue;
                }


                const senderId =
                    event.sender.id;

                const texto =
                    event.message.text;


                console.log(
                    `💬 Mensaje de ${senderId}: "${texto}"`
                );


                // ------------------------------------------------
                // 1. OBTENER / CREAR USUARIO
                // ------------------------------------------------

                const usuario =
                    await obtenerUsuario(
                        senderId
                    );


                // ------------------------------------------------
                // 2. GENERAR RESPUESTA
                // ------------------------------------------------

                const respuesta =
                    obtenerRespuesta(
                        texto,
                        usuario
                    );


                // ------------------------------------------------
                // 3. GUARDAR HISTORIAL
                // ------------------------------------------------

                await guardarInteraccion(
                    senderId,
                    texto,
                    respuesta
                );


                // ------------------------------------------------
                // 4. ENVIAR RESPUESTA
                // ------------------------------------------------

                await enviarMensaje(
                    senderId,
                    respuesta
                );
            }
        }

    } catch (error) {

        console.error(
            "❌ Error procesando mensaje:"
        );

        console.error(error);
    }
});


// ============================================================
// ENVIAR MENSAJE A FACEBOOK
// ============================================================

async function enviarMensaje(
    id,
    texto
) {

    try {

        await axios.post(

            "https://graph.facebook.com/v20.0/me/messages",

            {
                recipient: {
                    id: id
                },

                message: {
                    text: texto
                }
            },

            {
                params: {
                    access_token:
                        PAGE_ACCESS_TOKEN
                }
            }
        );


        console.log(
            "🚀 Respuesta enviada correctamente."
        );

    } catch (error) {

        console.error(
            "❌ Error enviando mensaje a Facebook:"
        );

        console.error(
            error.response?.data ||
            error.message
        );
    }
}


// ============================================================
// HEALTH CHECK
// ============================================================

app.get("/health", async (req, res) => {

    try {

        const cantidadUsuarios =
            await usuariosCollection
                .countDocuments();


        res.status(200).json({

            estado: "OK",

            servidor: "Cine Clásico",

            mongodb: "conectado",

            baseDatos: DB_NAME,

            coleccion: "usuarios",

            usuarios: cantidadUsuarios,

            fecha: new Date()
        });

    } catch (error) {

        console.error(
            "❌ Error en /health:",
            error
        );


        res.status(500).json({

            estado: "ERROR",

            mongodb: "error",

            mensaje: error.message
        });
    }
});


// ============================================================
// DEBUG MONGODB
// ============================================================

app.get(
    "/debug-mongodb",
    async (req, res) => {

        try {

            // ----------------------------------------------------
            // CONTAR USUARIOS
            // ----------------------------------------------------

            const cantidadUsuarios =
                await usuariosCollection
                    .countDocuments();


            // ----------------------------------------------------
            // OBTENER PRIMER USUARIO
            // ----------------------------------------------------

            const usuario =
                await usuariosCollection
                    .findOne({});


            // ----------------------------------------------------
            // INFORMACIÓN DE MONGODB
            // ----------------------------------------------------

            const informacionMongo =
                await db.command({
                    hello: 1
                });


            res.status(200).json({

                estado: "OK",

                mongodb: "conectado",

                baseDatos:
                    db.databaseName,

                coleccion:
                    usuariosCollection.collectionName,

                usuarios:
                    cantidadUsuarios,

                usuarioEncontrado:
                    usuario
                        ? {

                            id:
                                usuario._id,

                            messengerId:
                                usuario.messengerId,

                            nombre:
                                usuario.nombre,

                            historial:
                                usuario.historial
                                    ?.length || 0,

                            peliculasFavoritas:
                                usuario.peliculasFavoritas
                                    ?.length || 0,

                            directoresFavoritos:
                                usuario.directoresFavoritos
                                    ?.length || 0,

                            actoresFavoritos:
                                usuario.actoresFavoritos
                                    ?.length || 0,

                            generosFavoritos:
                                usuario.generosFavoritos
                                    ?.length || 0,

                            fechaRegistro:
                                usuario.fechaRegistro,

                            ultimaInteraccion:
                                usuario.ultimaInteraccion

                        }

                        : null,

                mongodbInfo: {

                    host:
                        informacionMongo.me,

                    primary:
                        informacionMongo.primary,

                    setName:
                        informacionMongo.setName
                },

                fecha:
                    new Date()
            });


        } catch (error) {

            console.error(
                "❌ Error en /debug-mongodb:"
            );

            console.error(error);


            res.status(500).json({

                estado: "ERROR",

                mensaje:
                    error.message
            });
        }
    }
);


// ============================================================
// CONSULTAR USUARIO ESPECÍFICO
// ============================================================

app.get(
    "/usuario/:messengerId",
    async (req, res) => {

        try {

            const messengerId =
                req.params.messengerId;


            const usuario =
                await usuariosCollection
                    .findOne({
                        messengerId:
                            messengerId
                    });


            if (!usuario) {

                return res.status(404).json({

                    estado: "ERROR",

                    mensaje:
                        "Usuario no encontrado"
                });
            }


            res.status(200).json({

                estado: "OK",

                usuario: usuario
            });


        } catch (error) {

            console.error(
                "❌ Error consultando usuario:",
                error
            );


            res.status(500).json({

                estado: "ERROR",

                mensaje:
                    error.message
            });
        }
    }
);


// ============================================================
// INICIAR SERVIDOR
// ============================================================

async function iniciarServidor() {

    try {

        await conectarMongoDB();


        app.listen(
            PORT,
            () => {

                console.log(
                    `🤖 Bot iniciado y escuchando en el puerto ${PORT}`
                );

                console.log(
                    `🌐 Puerto: ${PORT}`
                );

                console.log(
                    "🏥 Health: /health"
                );

                console.log(
                    "🔎 Debug MongoDB: /debug-mongodb"
                );

                console.log(
                    "👤 Usuario: /usuario/:messengerId"
                );
            }
        );

    } catch (error) {

        console.error(
            "❌ No se pudo iniciar el servidor:"
        );

        console.error(error);

        process.exit(1);
    }
}


iniciarServidor();