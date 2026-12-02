const fs = require("fs");
const path = require("path");
const readline = require("readline/promises");
const { stdin: input, stdout: output } = require("process");

const caminhoCsv = path.join(__dirname, "historico_habitos.csv");

// ==========================================
// AUXILIARES DE DATA (dd/mm/aaaa)
// ==========================================

function validarDataBr(dataStr) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dataStr.trim());
  if (!match) return false;

  const dia = Number(match[1]);
  const mes = Number(match[2]);
  const ano = Number(match[3]);

  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return false;

  const dataObj = new Date(ano, mes - 1, dia);
  return (
    dataObj.getFullYear() === ano &&
    dataObj.getMonth() === mes - 1 &&
    dataObj.getDate() === dia
  );
}

// Converte "dd/mm/aaaa" (ou "aaaa-mm-dd") para "aaaammdd" para ordenar e buscar com precisão
function dataParaChaveOrdenacao(dataStr) {
  const limpa = dataStr.trim();
  const brMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(limpa);
  if (brMatch) {
    return `${brMatch[3]}${brMatch[2]}${brMatch[1]}`;
  }

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(limpa);
  if (isoMatch) {
    return `${isoMatch[1]}${isoMatch[2]}${isoMatch[3]}`;
  }

  return limpa;
}

// ==========================================
// LEITURA, PONTUAÇÃO, CLASSIFICAÇÃO E SALVAR
// ==========================================

function lerHistoricoCsv() {
  if (!fs.existsSync(caminhoCsv)) {
    return [];
  }

  const conteudo = fs.readFileSync(caminhoCsv, "utf-8").trim();
  if (!conteudo) {
    return [];
  }

  const linhas = conteudo.split("\n").filter((l) => l.trim() !== "");
  if (linhas.length <= 1) {
    return [];
  }

  return linhas.slice(1).map((linha) => {
    const [
      data,
      jogador,
      foiAcademiaStr,
      notaAcademiaStr,
      alimentacaoStr,
      leituraStr,
      estudosStr,
      pontuacaoSalvaStr,
      classificacaoSalva
    ] = linha.split(",");

    return {
      data: data.trim(),
      jogador: jogador.trim(),
      foi_academia: foiAcademiaStr.trim() === "true",
      nota_academia: Number(notaAcademiaStr),
      alimentacao: Number(alimentacaoStr),
      leitura: Number(leituraStr),
      estudos: Number(estudosStr),
      pontuacao_dia: Number(pontuacaoSalvaStr),
      classificacao_dia: classificacaoSalva ? classificacaoSalva.trim() : ""
    };
  });
}

function calcularPontuacao(registro) {
  let pontos = 0;

  if (registro.foi_academia) {
    pontos += 30 + registro.nota_academia * 3;
  }

  pontos += registro.alimentacao * 6;
  pontos += registro.leitura * 1;
  pontos += registro.estudos * 1;

  // Bônus de consistência em leitura + estudos
  if (registro.estudos >= 60 && registro.leitura >= 15) {
    pontos += 15;
  }

  // Penalidade de dia descuidado
  if (!registro.foi_academia && registro.alimentacao <= 2) {
    pontos -= 10;
  }

  if (pontos < 0) {
    pontos = 0;
  }

  return pontos;
}

function classificarDia(pontuacao) {
  if (pontuacao >= 200) {
    return "Lenda";
  } else if (pontuacao >= 100) {
    return "Alta Performance";
  } else if (pontuacao >= 50) {
    return "Dentro da Meta";
  } else {
    return "Morto";
  }
}

function salvarHistoricoCsv(registros) {
  const cabecalho =
    "data,jogador,foi_academia,nota_academia,alimentacao,leitura,estudos,pontuacao_dia,classificacao_dia";

  const linhas = registros.map((r) =>
    [
      r.data,
      r.jogador,
      r.foi_academia,
      r.nota_academia,
      r.alimentacao,
      r.leitura,
      r.estudos,
      r.pontuacao_dia,
      r.classificacao_dia
    ].join(",")
  );

  const conteudoFinal = [cabecalho, ...linhas].join("\n") + "\n";
  fs.writeFileSync(caminhoCsv, conteudoFinal, "utf-8");
}

function registrarDia(dadosDia) {
  const historico = lerHistoricoCsv();

  const jaExiste = historico.some(
    (item) =>
      dataParaChaveOrdenacao(item.data) === dataParaChaveOrdenacao(dadosDia.data) &&
      item.jogador.toLowerCase() === dadosDia.jogador.toLowerCase()
  );

  if (jaExiste) {
    console.log(
      `\nAviso: já existe um registro para ${dadosDia.jogador} na data ${dadosDia.data}. Use a opção de editar registro.`
    );
    return null;
  }

  const pontuacao_dia = calcularPontuacao(dadosDia);
  const classificacao_dia = classificarDia(pontuacao_dia);

  const novoRegistro = {
    ...dadosDia,
    pontuacao_dia,
    classificacao_dia
  };

  historico.push(novoRegistro);
  salvarHistoricoCsv(historico);

  console.log(
    `\nRegistrado com sucesso! ${novoRegistro.data} | ${novoRegistro.jogador} | ${pontuacao_dia} pts (${classificacao_dia})`
  );

  return novoRegistro;
}

function editarRegistro(dataAlvo, nomeJogador, novosCampos) {
  const historico = lerHistoricoCsv();
  const chaveAlvo = dataParaChaveOrdenacao(dataAlvo);

  const indice = historico.findIndex(
    (item) =>
      dataParaChaveOrdenacao(item.data) === chaveAlvo &&
      item.jogador.toLowerCase() === nomeJogador.trim().toLowerCase()
  );

  if (indice === -1) {
    console.log(
      `\nRegistro não encontrado para "${nomeJogador}" na data ${dataAlvo}.`
    );
    return null;
  }

  const atualizadoSemPontos = {
    ...historico[indice],
    ...novosCampos
  };

  // Se não foi à academia, zera a nota da academia por consistência
  if (!atualizadoSemPontos.foi_academia) {
    atualizadoSemPontos.nota_academia = 0;
  }

  const pontuacao_dia = calcularPontuacao(atualizadoSemPontos);
  const classificacao_dia = classificarDia(pontuacao_dia);

  const registroFinal = {
    ...atualizadoSemPontos,
    pontuacao_dia,
    classificacao_dia
  };

  historico[indice] = registroFinal;
  salvarHistoricoCsv(historico);

  console.log(
    `\nRegistro atualizado com sucesso! ${registroFinal.data} | ${registroFinal.jogador} | ${pontuacao_dia} pts (${classificacao_dia})`
  );

  return registroFinal;
}

// ==========================================
// BUSCA (BINARY SEARCH) E FILTROS
// ==========================================

function buscarPorData(historico, dataAlvo) {
  const chaveAlvo = dataParaChaveOrdenacao(dataAlvo);
  const ordenada = ordenarPorData(historico, "asc");

  let inicio = 0;
  let fim = ordenada.length - 1;
  let indiceEncontrado = -1;

  while (inicio <= fim) {
    const meio = Math.floor((inicio + fim) / 2);
    const chaveMeio = dataParaChaveOrdenacao(ordenada[meio].data);
    const comparacao = chaveMeio.localeCompare(chaveAlvo);

    if (comparacao === 0) {
      indiceEncontrado = meio;
      break;
    } else if (comparacao < 0) {
      inicio = meio + 1;
    } else {
      fim = meio - 1;
    }
  }

  if (indiceEncontrado === -1) {
    return [];
  }

  const resultados = [ordenada[indiceEncontrado]];

  let esq = indiceEncontrado - 1;
  while (esq >= 0 && dataParaChaveOrdenacao(ordenada[esq].data) === chaveAlvo) {
    resultados.unshift(ordenada[esq]);
    esq--;
  }

  let dir = indiceEncontrado + 1;
  while (
    dir < ordenada.length &&
    dataParaChaveOrdenacao(ordenada[dir].data) === chaveAlvo
  ) {
    resultados.push(ordenada[dir]);
    dir++;
  }

  return resultados;
}

function filtrarPorJogador(historico, nomeJogador) {
  return historico.filter(
    (item) => item.jogador.toLowerCase() === nomeJogador.trim().toLowerCase()
  );
}

function filtrarModoLendario(historico) {
  return historico.filter((item) => item.classificacao_dia === "Lenda");
}

function exibirRegistros(lista, titulo = "Resultados") {
  console.log(`\n=== ${titulo} (${lista.length}) ===`);

  if (lista.length === 0) {
    console.log("Nenhum registro encontrado.");
    return;
  }

  lista.forEach((r) => {
    console.log(
      `${r.data} | ${r.jogador} | ${r.pontuacao_dia} pts [${r.classificacao_dia}] | Academia: ${r.foi_academia ? "Sim" : "Não"} | Leitura: ${r.leitura}p | Estudos: ${r.estudos}m`
    );
  });
}

// ==========================================
// ORDENAÇÃO (BUBBLE SORT)
// ==========================================

function ordenarPorData(historico, ordem = "asc") {
  const lista = [...historico];
  const n = lista.length;

  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < n - 1 - i; j++) {
      const chaveA = dataParaChaveOrdenacao(lista[j].data);
      const chaveB = dataParaChaveOrdenacao(lista[j + 1].data);
      const comparacao = chaveA.localeCompare(chaveB);
      const deveTrocar = ordem === "desc" ? comparacao < 0 : comparacao > 0;

      if (deveTrocar) {
        const temp = lista[j];
        lista[j] = lista[j + 1];
        lista[j + 1] = temp;
      }
    }
  }

  return lista;
}

function ordenarPorPontuacao(historico, ordem = "desc") {
  const lista = [...historico];
  const n = lista.length;

  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < n - 1 - i; j++) {
      const deveTrocar =
        ordem === "asc"
          ? lista[j].pontuacao_dia > lista[j + 1].pontuacao_dia
          : lista[j].pontuacao_dia < lista[j + 1].pontuacao_dia;

      if (deveTrocar) {
        const temp = lista[j];
        lista[j] = lista[j + 1];
        lista[j + 1] = temp;
      }
    }
  }

  return lista;
}

function ordenarPorEstudosELeitura(historico, ordem = "desc") {
  const lista = [...historico];
  const n = lista.length;

  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < n - 1 - i; j++) {
      let deveTrocar = false;

      if (lista[j].estudos !== lista[j + 1].estudos) {
        deveTrocar =
          ordem === "asc"
            ? lista[j].estudos > lista[j + 1].estudos
            : lista[j].estudos < lista[j + 1].estudos;
      } else {
        deveTrocar =
          ordem === "asc"
            ? lista[j].leitura > lista[j + 1].leitura
            : lista[j].leitura < lista[j + 1].leitura;
      }

      if (deveTrocar) {
        const temp = lista[j];
        lista[j] = lista[j + 1];
        lista[j + 1] = temp;
      }
    }
  }

  return lista;
}

// ==========================================
// RELATÓRIO E PLACAR COMPETITIVO
// ==========================================

function gerarRelatorioCompleto(historico) {
  const jogadores = ["Voce", "Namorada"];

  console.log("\n==================================================");
  console.log("      RELATÓRIO E PLACAR - ARENA DE HÁBITOS");
  console.log("==================================================");

  const resumoJogadores = {};

  jogadores.forEach((nome) => {
    const registrosJogador = filtrarPorJogador(historico, nome);

    if (registrosJogador.length === 0) {
      resumoJogadores[nome] = {
        totalPontos: 0,
        mediaPontos: 0,
        mediaLeitura: 0,
        mediaEstudos: 0,
        recordeMaior: null,
        recordeMenor: null,
        primeiro: null,
        ultimo: null,
        variacaoPercentual: 0
      };
      return;
    }

    const ordenadosPorData = ordenarPorData(registrosJogador, "asc");

    let somaPontos = 0;
    let somaLeitura = 0;
    let somaEstudos = 0;

    let recordeMaior = ordenadosPorData[0];
    let recordeMenor = ordenadosPorData[0];

    ordenadosPorData.forEach((reg) => {
      somaPontos += reg.pontuacao_dia;
      somaLeitura += reg.leitura;
      somaEstudos += reg.estudos;

      if (reg.pontuacao_dia > recordeMaior.pontuacao_dia) {
        recordeMaior = reg;
      }
      if (reg.pontuacao_dia < recordeMenor.pontuacao_dia) {
        recordeMenor = reg;
      }
    });

    const qtdDias = ordenadosPorData.length;
    const primeiro = ordenadosPorData[0];
    const ultimo = ordenadosPorData[qtdDias - 1];

    let variacaoPercentual = 0;
    if (primeiro.pontuacao_dia > 0) {
      variacaoPercentual =
        ((ultimo.pontuacao_dia - primeiro.pontuacao_dia) /
          primeiro.pontuacao_dia) *
        100;
    } else if (ultimo.pontuacao_dia > 0) {
      variacaoPercentual = 100;
    }

    resumoJogadores[nome] = {
      totalPontos: somaPontos,
      mediaPontos: somaPontos / qtdDias,
      mediaLeitura: somaLeitura / qtdDias,
      mediaEstudos: somaEstudos / qtdDias,
      recordeMaior,
      recordeMenor,
      primeiro,
      ultimo,
      variacaoPercentual
    };
  });

  const pontosVoce = resumoJogadores["Voce"].totalPontos;
  const pontosNamorada = resumoJogadores["Namorada"].totalPontos;
  const diferenca = Math.abs(pontosVoce - pontosNamorada);

  console.log("\n--- 1. PLACAR GERAL ACUMULADO ---");
  console.log(`Voce: ${pontosVoce} pts | Namorada: ${pontosNamorada} pts`);

  if (pontosVoce > pontosNamorada) {
    console.log(`Status: Voce está vencendo por ${diferenca} pontos!`);
  } else if (pontosNamorada > pontosVoce) {
    console.log(`Status: Namorada está vencendo por ${diferenca} pontos!`);
  } else {
    console.log("Status: Empate técnico no placar geral!");
  }

  jogadores.forEach((nome) => {
    const dados = resumoJogadores[nome];
    console.log(`\n--- DESEMPENHO INDIVIDUAL: ${nome.toUpperCase()} ---`);

    if (!dados.primeiro) {
      console.log("Sem registros para este jogador.");
      return;
    }

    console.log(
      `Médias -> Pontos/dia: ${dados.mediaPontos.toFixed(1)} | Leitura: ${dados.mediaLeitura.toFixed(1)} pág | Estudos: ${dados.mediaEstudos.toFixed(1)} min`
    );
    console.log(
      `Maior dia -> ${dados.recordeMaior.pontuacao_dia} pts em ${dados.recordeMaior.data} (${dados.recordeMaior.classificacao_dia})`
    );
    console.log(
      `Menor dia -> ${dados.recordeMenor.pontuacao_dia} pts em ${dados.recordeMenor.data} (${dados.recordeMenor.classificacao_dia})`
    );

    const sinal = dados.variacaoPercentual >= 0 ? "+" : "";
    console.log(
      `Evolução -> Primeiro (${dados.primeiro.data}): ${dados.primeiro.pontuacao_dia} pts -> Último (${dados.ultimo.data}): ${dados.ultimo.pontuacao_dia} pts (${sinal}${dados.variacaoPercentual.toFixed(1)}%)`
    );
  });

  console.log("\n==================================================\n");
}

// ==========================================
// APOIO E MENU INTERATIVO
// ==========================================

async function pausarParaVoltarMenu(rl) {
  await rl.question("\nPressione ENTER para voltar ao menu principal...");
}

async function perguntarDataBr(rl, pergunta, permitirVoltar = true) {
  while (true) {
    const sufixo = permitirVoltar ? " (ou 'v' para voltar ao menu)" : "";
    const resposta = (await rl.question(`${pergunta}${sufixo}: `)).trim();

    if (permitirVoltar && resposta.toLowerCase() === "v") {
      return null;
    }

    if (validarDataBr(resposta)) {
      return resposta;
    }

    console.log("Data inválida! Use o formato dd/mm/aaaa (ex: 28/11/2026).");
  }
}

async function perguntarJogador(rl, permitirVoltar = true) {
  while (true) {
    const sufixo = permitirVoltar ? " (ou 'v' para voltar)" : "";
    const entrada = (
      await rl.question(`Jogador (Voce / Namorada)${sufixo}: `)
    ).trim();

    if (permitirVoltar && entrada.toLowerCase() === "v") {
      return null;
    }
    if (entrada.toLowerCase() === "voce" || entrada.toLowerCase() === "você") {
      return "Voce";
    }
    if (entrada.toLowerCase() === "namorada") {
      return "Namorada";
    }

    console.log("Digite 'Voce' ou 'Namorada'.");
  }
}

async function perguntarBoolean(rl, pergunta, valorAtual = null) {
  const dicaAtual =
    valorAtual === null ? "(s/n)" : `(s/n) [atual: ${valorAtual ? "s" : "n"}, ENTER mantém]`;

  while (true) {
    const resposta = (await rl.question(`${pergunta} ${dicaAtual}: `))
      .trim()
      .toLowerCase();

    if (resposta === "" && valorAtual !== null) {
      return valorAtual;
    }
    if (["s", "sim", "true", "1"].includes(resposta)) {
      return true;
    }
    if (["n", "nao", "não", "false", "0"].includes(resposta)) {
      return false;
    }

    console.log("Entrada inválida. Digite 's' para sim ou 'n' para não.");
  }
}

async function perguntarNumero(rl, pergunta, min = null, max = null, valorAtual = null) {
  const dicaAtual = valorAtual !== null ? ` [atual: ${valorAtual}, ENTER mantém]` : "";

  while (true) {
    const entrada = (await rl.question(`${pergunta}${dicaAtual}: `)).trim();

    if (entrada === "" && valorAtual !== null) {
      return valorAtual;
    }

    const valor = Number(entrada);
    if (entrada === "" || Number.isNaN(valor)) {
      console.log("Digite um número válido.");
      continue;
    }
    if (min !== null && valor < min) {
      console.log(`O valor deve ser no mínimo ${min}.`);
      continue;
    }
    if (max !== null && valor > max) {
      console.log(`O valor deve ser no máximo ${max}.`);
      continue;
    }

    return valor;
  }
}

async function iniciarMenu() {
  const rl = readline.createInterface({ input, output });
  let executando = true;

  while (executando) {
    console.log("\n==========================================");
    console.log("      ARENA DE HÁBITOS DO CASAL - MENU");
    console.log("==========================================");
    console.log("1 - Registrar fechamento do dia");
    console.log("2 - Buscar desempenho por data (Binary Search)");
    console.log("3 - Filtrar registros por jogador");
    console.log("4 - Filtrar dias no Modo Lendário");
    console.log("5 - Ordenar histórico (Bubble Sort)");
    console.log("6 - Ver Relatório e Placar Competitivo");
    console.log("7 - Editar registro existente");
    console.log("0 - Sair");
    console.log("==========================================");

    const opcao = (await rl.question("Escolha uma opção: ")).trim();
    const historico = lerHistoricoCsv();

    switch (opcao) {
      case "1": {
        const data = await perguntarDataBr(rl, "Data (dd/mm/aaaa)", true);
        if (!data) break;

        const jogador = await perguntarJogador(rl, true);
        if (!jogador) break;

        const foi_academia = await perguntarBoolean(rl, "Foi à academia?");
        const nota_academia = foi_academia
          ? await perguntarNumero(rl, "Nota academia (1 a 5)", 1, 5)
          : 0;
        const alimentacao = await perguntarNumero(
          rl,
          "Nota alimentação (1 a 5)",
          1,
          5
        );
        const leitura = await perguntarNumero(rl, "Páginas lidas", 0);
        const estudos = await perguntarNumero(rl, "Minutos estudados", 0);

        registrarDia({
          data,
          jogador,
          foi_academia,
          nota_academia,
          alimentacao,
          leitura,
          estudos
        });

        await pausarParaVoltarMenu(rl);
        break;
      }

      case "2": {
        const dataAlvo = await perguntarDataBr(
          rl,
          "Digite a data (dd/mm/aaaa)",
          true
        );
        if (!dataAlvo) break;

        const encontrados = buscarPorData(historico, dataAlvo);
        exibirRegistros(encontrados, `Desempenho em ${dataAlvo}`);
        await pausarParaVoltarMenu(rl);
        break;
      }

      case "3": {
        const nome = await perguntarJogador(rl, true);
        if (!nome) break;

        const filtrados = filtrarPorJogador(historico, nome);
        exibirRegistros(filtrados, `Registros de ${nome}`);
        await pausarParaVoltarMenu(rl);
        break;
      }

      case "4": {
        const lendarios = filtrarModoLendario(historico);
        exibirRegistros(lendarios, "Dias no Modo Lendário");
        await pausarParaVoltarMenu(rl);
        break;
      }

      case "5": {
        console.log("\nCritério de ordenação (Bubble Sort):");
        console.log("1 - Data (mais antiga -> mais recente)");
        console.log("2 - Data (mais recente -> mais antiga)");
        console.log("3 - Maior Pontuação");
        console.log("4 - Tempo de Estudo e Leitura");
        console.log("0 - Voltar ao menu principal");

        const tipoOrd = (await rl.question("Escolha: ")).trim();

        if (tipoOrd === "0") {
          break;
        } else if (tipoOrd === "1") {
          exibirRegistros(
            ordenarPorData(historico, "asc"),
            "Bubble Sort - Data (Asc)"
          );
        } else if (tipoOrd === "2") {
          exibirRegistros(
            ordenarPorData(historico, "desc"),
            "Bubble Sort - Data (Desc)"
          );
        } else if (tipoOrd === "3") {
          exibirRegistros(
            ordenarPorPontuacao(historico, "desc"),
            "Bubble Sort - Maior Pontuação"
          );
        } else if (tipoOrd === "4") {
          exibirRegistros(
            ordenarPorEstudosELeitura(historico, "desc"),
            "Bubble Sort - Estudos e Leitura"
          );
        } else {
          console.log("Opção de ordenação inválida.");
        }

        await pausarParaVoltarMenu(rl);
        break;
      }

      case "6": {
        gerarRelatorioCompleto(historico);
        await pausarParaVoltarMenu(rl);
        break;
      }

      case "7": {
        const dataAlvo = await perguntarDataBr(
          rl,
          "Data do registro a editar (dd/mm/aaaa)",
          true
        );
        if (!dataAlvo) break;

        const jogadorAlvo = await perguntarJogador(rl, true);
        if (!jogadorAlvo) break;

        const atual = historico.find(
          (item) =>
            dataParaChaveOrdenacao(item.data) ===
              dataParaChaveOrdenacao(dataAlvo) &&
            item.jogador.toLowerCase() === jogadorAlvo.toLowerCase()
        );

        if (!atual) {
          console.log(
            `\nNenhum registro encontrado para ${jogadorAlvo} em ${dataAlvo}.`
          );
          await pausarParaVoltarMenu(rl);
          break;
        }

        console.log("\n--- EDITANDO REGISTRO ---");
        exibirRegistros([atual], "Registro Atual");

        const foi_academia = await perguntarBoolean(
          rl,
          "Foi à academia?",
          atual.foi_academia
        );
        const nota_academia = foi_academia
          ? await perguntarNumero(
              rl,
              "Nota academia (1 a 5)",
              1,
              5,
              atual.nota_academia || 3
            )
          : 0;
        const alimentacao = await perguntarNumero(
          rl,
          "Nota alimentação (1 a 5)",
          1,
          5,
          atual.alimentacao
        );
        const leitura = await perguntarNumero(
          rl,
          "Páginas lidas",
          0,
          null,
          atual.leitura
        );
        const estudos = await perguntarNumero(
          rl,
          "Minutos estudados",
          0,
          null,
          atual.estudos
        );

        editarRegistro(dataAlvo, jogadorAlvo, {
          foi_academia,
          nota_academia,
          alimentacao,
          leitura,
          estudos
        });

        await pausarParaVoltarMenu(rl);
        break;
      }

      case "0": {
        console.log("Encerrando a Arena de Hábitos. Até a próxima!");
        executando = false;
        break;
      }

      default:
        console.log("Opção inválida. Tente novamente.");
    }
  }

  rl.close();
}

iniciarMenu();
