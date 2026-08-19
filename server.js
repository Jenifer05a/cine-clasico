const express = require("express");
const axios = require("axios");
const { MongoClient } = require("mongodb");
require("dotenv").config();

const app = express();

app.use(express.json());


// ============================================================
// CONFIGURACIÓN
// ============================================================

const VERIFY_TOKEN = process.env.VERIFY_TOKEN || "cineclasico";
const PAGE_ACCESS_TOKEN = process.env.PAGE_ACCESS_TOKEN;
const MONGODB_URI = process.env.MONGODB_URI;

const DB_NAME = process.env.MONGODB_DB_NAME || "cine_clasico";

const PORT = process.env.PORT || 3000;


// ============================================================
// VALIDAR VARIABLES
// ============================================================

if (!MONGODB_URI) {
    console.error("❌ ERROR: Falta la variable MONGODB_URI");
    process.exit(1);
}

if (!PAGE_ACCESS_TOKEN) {
    console.error("❌ ERROR: Falta la variable PAGE_ACCESS_TOKEN");
    process.exit(1);
}


// ============================================================
// MONGODB
// ============================================================

let db;
let usuariosCollection;

const mongoClient = new MongoClient(MONGODB_URI);


// ============================================================
// CONECTAR MONGODB
// ============================================================

async function conectarMongoDB() {

    try {

        console.log("🔄 Conectando a MongoDB...");

        await mongoClient.connect();

        // Base de datos
        db = mongoClient.db(DB_NAME);

        // Colección
        usuariosCollection = db.collection("usuarios");

        console.log("✅ Conectado correctamente a MongoDB");
        console.log(`🗄️ Base de datos: ${DB_NAME}`);
        console.log("📁 Colección: usuarios");


        // --------------------------------------------------------
        // CREAR ÍNDICE
        // --------------------------------------------------------

        await usuariosCollection.createIndex(
            { messengerId: 1 },
            { unique: true }
        );

        console.log("✅ Índice messengerId preparado");


        // --------------------------------------------------------
        // COMPROBAR COLECCIONES
        // --------------------------------------------------------

        const colecciones = await db
            .listCollections()
            .toArray();

        console.log(
            "📂 Colecciones:",
            colecciones.map(c => c.name)
        );


        // --------------------------------------------------------
        // CONTAR USUARIOS
        // --------------------------------------------------------

        const cantidadUsuarios =
            await usuariosCollection.countDocuments();

        console.log(
            `👥 Usuarios actualmente registrados: ${cantidadUsuarios}`
        );

        console.log("✅ Colección de usuarios preparada");

    } catch (error) {

        console.error("❌ Error conectando a MongoDB:");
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

        let usuario = await usuariosCollection.findOne({
            messengerId: messengerId
        });


        // ========================================================
        // USUARIO NUEVO
        // ========================================================

        if (!usuario) {

            console.log(
                `👤 Usuario no encontrado. Creando usuario...`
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


            // ----------------------------------------------------
            // INSERTAR
            // ----------------------------------------------------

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
            // VOLVER A CONSULTAR
            // ----------------------------------------------------

            usuario =
                await usuariosCollection.findOne({
                    _id: resultado.insertedId
                });


            if (!usuario) {

                throw new Error(
                    "El usuario fue insertado pero no pudo recuperarse de MongoDB."
                );
            }


            console.log(
                "✅ VERIFICACIÓN: usuario encontrado después del INSERT"
            );

        }


        // ========================================================
        // USUARIO EXISTENTE
        // ========================================================

        else {

            console.log(
                `👤 Usuario reconocido: ${messengerId}`
            );


            // ----------------------------------------------------
            // ACTUALIZAR ÚLTIMA INTERACCIÓN
            // ----------------------------------------------------

            const resultado =
                await usuariosCollection.updateOne(

                    {
                        messengerId: messengerId
                    },

                    {
                        $set: {
                            ultimaInteraccion: new Date()
                        }
                    }
                );


            console.log(
                `🔄 Usuario actualizado. Documentos modificados: ${resultado.modifiedCount}`
            );


            // Volver a consultar para tener la versión actualizada
            usuario =
                await usuariosCollection.findOne({
                    messengerId: messengerId
                });

        }


        // ========================================================
        // COMPROBACIÓN FINAL
        // ========================================================

        const usuarioComprobado =
            await usuariosCollection.findOne({
                messengerId: messengerId
            });


        if (!usuarioComprobado) {

            throw new Error(
                "❌ ERROR: MongoDB no encontró al usuario después de la operación."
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

                        ultimaInteraccion: new Date()
                    }
                }
            );


        // --------------------------------------------------------
        // COMPROBAR QUE REALMENTE SE MODIFICÓ
        // --------------------------------------------------------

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


        if (resultado.modifiedCount === 0) {

            console.warn(
                "⚠️ MongoDB encontró el usuario pero no modificó el documento."
            );

        } else {

            console.log(
                "💾 Interacción guardada correctamente"
            );
        }


        // --------------------------------------------------------
        // COMPROBAR DOCUMENTO
        // --------------------------------------------------------

        const usuarioActualizado =
            await usuariosCollection.findOne({
                messengerId: messengerId
            });


        if (!usuarioActualizado) {

            throw new Error(
                "No se pudo recuperar el usuario después de guardar la interacción."
            );
        }


        console.log(
            `📚 Historial actual: ${usuarioActualizado.historial.length} mensajes`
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

    const textoLimpio = texto
        .toLowerCase()
        .trim()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");


    // ========================================================
    // RESPUESTAS
    // ========================================================

    const respuestas = {

        // ----------------------------------------------------
        // SALUDO
        // ----------------------------------------------------

        "hola":
`🎬 Bienvenid@ al Chatbot de Cine Clásico

Puedes consultar por cualquiera de estas opciones:

• Películas: Casablanca, Psicosis, Ciudadano Kane, Vértigo, Metrópolis, El Mago de Oz, 12 Hombres en Pugna, Cantando bajo la lluvia, Lo que el viento se llevó

• Directores: Hitchcock, Kubrick, Billy Wilder, Kurosawa

• Actores: Audrey Hepburn, Marilyn Monroe, Humphrey Bogart

• Extras: Escribe "recomiendame" o "frases"`,



        // ====================================================
        // PELÍCULAS
        // ====================================================

        "casablanca":
`🎬 Casablanca (1942)
👤 Director: Michael Curtiz
🎭 Reparto: Humphrey Bogart, Ingrid Bergman

📖 ¿De qué trata?
Durante la Segunda Guerra Mundial, Rick Blaine, dueño de un club nocturno en Marruecos, debe decidir entre mantener su neutralidad o ayudar a su antiguo amor (Ilsa) y a su esposo a escapar de los nazis.

💡 Dato curioso: La famosa frase "Tócala de nuevo, Sam" nunca se dice así en la película (la frase real es "Play it once, Sam"). Ganó 3 premios Oscar, incluyendo Mejor Película.`,


        "psicosis":
`🎬 Psicosis (1960)
👤 Director: Alfred Hitchcock
🎭 Reparto: Anthony Perkins, Janet Leigh

📖 ¿De qué trata?
Marion Crane huye tras robar dinero de su empresa y se hospeda en el solitario Bates Motel, atendido por el tímido Norman Bates y bajo la sombra de su dominante madre.

💡 Dato curioso: Fue la primera película estadounidense en mostrar un inodoro corriendo agua en pantalla. El sonido del apuñalamiento en la ducha se grabó clavando un cuchillo en un melón.`,


        "ciudadano kane":
`🎬 Ciudadano Kane (1941)
👤 Director: Orson Welles
🎭 Reparto: Orson Welles, Joseph Cotten

📖 ¿De qué trata?
Un grupo de periodistas investiga la turbulenta vida del magnate de la prensa Charles Foster Kane para descubrir el significado de su última palabra antes de morir: "Rosebud".

💡 Dato curioso: Orson Welles coescribió, dirigió y protagonizó la película con solo 25 años. Innovó la técnica del "enfoque profundo" (deep focus), permitiendo ver nítido tanto el primer plano como el fondo.`,


        "vertigo":
`🎬 Vértigo / De entre los muertos (1958)
👤 Director: Alfred Hitchcock
🎭 Reparto: James Stewart, Kim Novak

📖 ¿De qué trata?
John "Scottie" Ferguson, un detective retirado que sufre de acrofobia (miedo a las alturas), es contratado para vigilar a la esposa de un amigo, desarrollándose una obsesión fatal.

💡 Dato curioso: Popularizó el efecto de cámara "Dolly Zoom", utilizado para transmitir visualmente la sensación de vértigo.`,


        "metropolis":
`🎬 Metrópolis (1927)
👤 Director: Fritz Lang
🎭 Reparto: Gustav Fröhlich, Brigitte Helm

📖 ¿De qué trata?
En una distopía futurista dividida entre ricos en la superficie y obreros explotados en el subterráneo, el hijo del gobernante se enamora de una líder obrera y busca reconciliar a ambas clases.

💡 Dato curioso: Es una de las grandes obras del Expresionismo Alemán y fue inscrita en el registro Memoria del Mundo de la UNESCO.`,


        "el mago de oz":
`🎬 El Mago de Oz (1939)
👤 Director: Victor Fleming
🎭 Reparto: Judy Garland, Frank Morgan

📖 ¿De qué trata?
La joven Dorothy es transportada por un tornado desde Kansas a la fantástica tierra de Oz. Junto a un espantapájaros, un hombre de hojalata y un león cobarde, viaja para pedirle al Mago regresar a su hogar.

💡 Dato curioso: Fue pionera en el uso del Technicolor brillante al cambiar del tono sepia de Kansas a un mundo lleno de color en Oz.`,


        "12 hombres en pugna":
`🎬 12 Hombres en Pugna / 12 Angry Men (1957)
👤 Director: Sidney Lumet
🎭 Reparto: Henry Fonda, Lee J. Cobb

📖 ¿De qué trata?
Un jurado de 12 hombres debe decidir si un joven es culpable de homicidio. Lo que parece un veredicto rápido se complica cuando un solo jurado vota "no culpable" y exige debatir las pruebas.

💡 Dato curioso: Casi toda la película transcurre dentro de una sola habitación.`,


        "cantando bajo la lluvia":
`🎬 Cantando bajo la lluvia (1952)
👤 Directores: Gene Kelly, Stanley Donen
🎭 Reparto: Gene Kelly, Debbie Reynolds

📖 ¿De qué trata?
Muestra el caótico y divertido paso del cine mudo al cine sonoro en Hollywood a finales de los años 20, entre enredos amorosos y micrófonos defectuosos.

💡 Dato curioso: Gene Kelly filmó la mítica escena de baile bajo la lluvia mientras tenía fiebre.`,


        "lo que el viento se llevo":
`🎬 Lo que el viento se llevó (1939)
👤 Director: Victor Fleming
🎭 Reparto: Vivien Leigh, Clark Gable

📖 ¿De qué trata?
Ambientada en el sur de EE. UU. durante la Guerra Civil, narra la supervivencia y apasionada vida amorosa de Scarlett O'Hara tras el colapso de su estatus social.

💡 Dato curioso: Ganó 10 premios Oscar. Hattie McDaniel hizo historia al convertirse en la primera persona afroamericana en ganar un Premio de la Academia.`,


        // ====================================================
        // DIRECTORES
        // ====================================================

        "hitchcock":
`🎥 Alfred Hitchcock: "El Maestro del Suspenso".

Dirigió clásicos como Psicosis, Vértigo, La ventana indiscreta y Los pájaros.`,


        "kubrick":
`🎥 Stanley Kubrick:

Director perfeccionista conocido por 2001: Odisea del espacio, La naranja mecánica y El resplandor.`,


        "billy wilder":
`🎥 Billy Wilder:

Rey de la comedia y el cine negro. Dirigió Sunset Boulevard, Algunos prefieren quemarlo y El apartamento.`,


        "kurosawa":
`🎥 Akira Kurosawa:

Maestro del cine japonés. Sus películas como Los siete samuráis y Rashomon influyeron decisivamente en Hollywood.`,


        // ====================================================
        // ACTORES
        // ====================================================

        "audrey hepburn":
`🌟 Audrey Hepburn:

Ícono del cine y la moda.

Protagonizó Desayuno con diamantes, Roman Holiday y Sabrina.`,


        "marilyn monroe":
`🌟 Marilyn Monroe:

La gran estrella de Hollywood de los años 50.

Destacó en Algunos prefieren quemarlo y La tentación vive arriba.`,


        "humphrey bogart":
`🌟 Humphrey Bogart:

Símbolo del cine negro y drama.

Protagonista de Casablanca, El halcón maltés y La reina de África.`,


        // ====================================================
        // EXTRAS
        // ====================================================

        "recomiendame":
`🍿 Recomendación especial:

"Sunset Boulevard" (1950) de Billy Wilder.

Una visión oscura y brillante sobre la decadencia de la era dorada de Hollywood.`,


        "frases":
`💬 "Frankly, my dear, I don't give a damn" — Lo que el viento se llevó (1939).

💬 "Presiento que este es el comienzo de una hermosa amistad" — Casablanca (1942).`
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
            .filter(clave => clave !== "hola");


    for (const clave of clavesEspecificas) {

        const claveLimpia =
            clave
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "");


        if (textoLimpio.includes(claveLimpia)) {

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
// WEBHOOK GET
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


    return res.sendStatus(403);
});


// ============================================================
// WEBHOOK POST
// ============================================================

app.post("/webhook", async (req, res) => {

    const body = req.body;


    if (body.object !== "page") {

        return res.sendStatus(404);
    }


    // Responder inmediatamente a Meta
    res.status(200).send("EVENT_RECEIVED");


    try {

        for (const entry of body.entry || []) {

            for (const event of entry.messaging || []) {

                if (
                    event.message &&
                    event.message.text
                ) {

                    const senderId =
                        event.sender.id;

                    const texto =
                        event.message.text;


                    console.log(
                        `💬 Mensaje de ${senderId}: "${texto}"`
                    );


                    // --------------------------------------------
                    // 1. OBTENER / CREAR USUARIO
                    // --------------------------------------------

                    const usuario =
                        await obtenerUsuario(
                            senderId
                        );


                    // --------------------------------------------
                    // 2. GENERAR RESPUESTA
                    // --------------------------------------------

                    const respuesta =
                        obtenerRespuesta(
                            texto,
                            usuario
                        );


                    // --------------------------------------------
                    // 3. GUARDAR HISTORIAL
                    // --------------------------------------------

                    await guardarInteraccion(
                        senderId,
                        texto,
                        respuesta
                    );


                    // --------------------------------------------
                    // 4. ENVIAR RESPUESTA
                    // --------------------------------------------

                    await enviarMensaje(
                        senderId,
                        respuesta
                    );
                }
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

async function enviarMensaje(id, texto) {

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
            await usuariosCollection.countDocuments();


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

        res.status(500).json({

            estado: "ERROR",

            mongodb: "error",

            mensaje: error.message
        });
    }
});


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
                    `🏥 Health: /health`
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